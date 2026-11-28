package app.ubt.tracker

import android.content.Intent
import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDateTime
import java.time.Period
import kotlin.reflect.KClass

/**
 * Bridge between the web app and Android Health Connect. READ ONLY: the app never writes to Health Connect.
 *
 * Source keys used by the web app:
 *   steps       StepsRecord                       (aggregated per day, Health Connect removes duplicates)
 *   total_kcal  TotalCaloriesBurnedRecord          (aggregated per day)
 *   resting_hr  RestingHeartRateRecord             (single values, condensed in the web app)
 *   hrv         HeartRateVariabilityRmssdRecord    (single values, condensed in the web app)
 */
@CapacitorPlugin(name = "HealthConnect")
class HealthConnectPlugin : Plugin() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    private val types: Map<String, KClass<out Record>> = mapOf(
        "steps" to StepsRecord::class,
        "total_kcal" to TotalCaloriesBurnedRecord::class,
        "resting_hr" to RestingHeartRateRecord::class,
        "hrv" to HeartRateVariabilityRmssdRecord::class,
    )

    private fun wanted(): Set<String> =
        types.values.map { HealthPermission.getReadPermission(it) }.toSet() +
            HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY

    private fun client(): HealthConnectClient = HealthConnectClient.getOrCreate(context)

    override fun handleOnDestroy() {
        scope.cancel()
        super.handleOnDestroy()
    }

    /** available | update_required | unavailable */
    @PluginMethod
    fun availability(call: PluginCall) {
        val status = when (HealthConnectClient.getSdkStatus(context)) {
            HealthConnectClient.SDK_AVAILABLE -> "available"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update_required"
            else -> "unavailable"
        }
        call.resolve(JSObject().put("status", status))
    }

    @PluginMethod
    fun granted(call: PluginCall) {
        scope.launch {
            try {
                call.resolve(grantedResult(client().permissionController.getGrantedPermissions()))
            } catch (e: Exception) {
                call.reject(e.message ?: "Health Connect not reachable", "HC_ERROR", e)
            }
        }
    }

    private fun grantedResult(g: Set<String>): JSObject {
        val arr = JSArray()
        types.forEach { (key, cls) -> if (g.contains(HealthPermission.getReadPermission(cls))) arr.put(key) }
        return JSObject()
            .put("types", arr)
            .put("history", g.contains(HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY))
    }

    /** Opens Health Connect's own permission screen for the four types plus "access past data". */
    @PluginMethod
    fun requestAccess(call: PluginCall) {
        val contract = PermissionController.createRequestPermissionResultContract()
        val intent = contract.createIntent(context, wanted())
        startActivityForResult(call, intent, "permissionsResult")
    }

    @ActivityCallback
    private fun permissionsResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        // Read the real state afterwards: the result of the screen alone can be incomplete
        scope.launch {
            try {
                call.resolve(grantedResult(client().permissionController.getGrantedPermissions()))
            } catch (e: Exception) {
                call.reject(e.message ?: "Health Connect not reachable", "HC_ERROR", e)
            }
        }
    }

    /** Health Connect's settings (to revoke or change permissions). */
    @PluginMethod
    fun openSettings(call: PluginCall) {
        try {
            val i = Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS)
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(i)
            call.resolve()
        } catch (e: Exception) {
            call.reject(e.message ?: "Cannot open Health Connect", "HC_ERROR", e)
        }
    }

    private fun origins(call: PluginCall): Set<DataOrigin> {
        val arr = call.getArray("origins") ?: return emptySet()
        val out = mutableSetOf<DataOrigin>()
        for (i in 0 until arr.length()) out.add(DataOrigin(arr.getString(i)))
        return out
    }

    /**
     * Daily totals for steps or total_kcal. start/end are local date-times ("2026-01-01T00:00");
     * each slice is one day from start, so a custom day start (e.g. 04:00) works the same way.
     */
    @PluginMethod
    fun aggregateDaily(call: PluginCall) {
        val type = call.getString("type") ?: return call.reject("type missing")
        val start = LocalDateTime.parse(call.getString("start") ?: return call.reject("start missing"))
        val end = LocalDateTime.parse(call.getString("end") ?: return call.reject("end missing"))
        val metric = when (type) {
            "steps" -> StepsRecord.COUNT_TOTAL
            "total_kcal" -> TotalCaloriesBurnedRecord.ENERGY_TOTAL
            else -> return call.reject("type cannot be aggregated: $type")
        }
        val filter = origins(call)
        scope.launch {
            try {
                val out = JSArray()
                val apps = mutableSetOf<String>()
                var from = start
                while (from.isBefore(end)) {          // 60 days per request
                    val next = from.plusDays(60)
                    val to = if (next.isBefore(end)) next else end
                    val groups = client().aggregateGroupByPeriod(
                        AggregateGroupByPeriodRequest(
                            metrics = setOf(metric),
                            timeRangeFilter = TimeRangeFilter.between(from, to),
                            timeRangeSlicer = Period.ofDays(1),
                            dataOriginFilter = filter,
                        ),
                    )
                    for (g in groups) {
                        val v: Double? = when (type) {
                            "steps" -> g.result[StepsRecord.COUNT_TOTAL]?.toDouble()
                            else -> g.result[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.inKilocalories
                        }
                        g.result.dataOrigins.forEach { apps.add(it.packageName) }
                        if (v != null) out.put(JSObject().put("start", g.startTime.toString()).put("value", v))
                    }
                    from = to
                }
                val appList = JSArray()
                apps.forEach { appList.put(it) }
                call.resolve(JSObject().put("days", out).put("apps", appList))
            } catch (e: SecurityException) {
                call.reject("Permission missing for $type", "HC_PERMISSION", e)
            } catch (e: Exception) {
                call.reject(e.message ?: "Health Connect read failed", "HC_ERROR", e)
            }
        }
    }

    /** Single values (resting_hr, hrv) between two instants (milliseconds), with time zone and source app. */
    @PluginMethod
    fun readSamples(call: PluginCall) {
        val type = call.getString("type") ?: return call.reject("type missing")
        val startMs = call.getLong("startMs") ?: return call.reject("startMs missing")
        val endMs = call.getLong("endMs") ?: return call.reject("endMs missing")
        val filter = origins(call)
        scope.launch {
            try {
                val out = JSArray()
                val range = TimeRangeFilter.between(Instant.ofEpochMilli(startMs), Instant.ofEpochMilli(endMs))
                when (type) {
                    "resting_hr" -> {
                        var token: String? = null
                        do {
                            val r = client().readRecords(ReadRecordsRequest(recordType = RestingHeartRateRecord::class, timeRangeFilter = range, dataOriginFilter = filter, ascendingOrder = true, pageSize = 1000, pageToken = token))
                            r.records.forEach { out.put(sample(it.time, it.zoneOffset?.totalSeconds, it.beatsPerMinute.toDouble(), it.metadata.dataOrigin.packageName)) }
                            token = r.pageToken
                        } while (token != null)
                    }
                    "hrv" -> {
                        var token: String? = null
                        do {
                            val r = client().readRecords(ReadRecordsRequest(recordType = HeartRateVariabilityRmssdRecord::class, timeRangeFilter = range, dataOriginFilter = filter, ascendingOrder = true, pageSize = 1000, pageToken = token))
                            r.records.forEach { out.put(sample(it.time, it.zoneOffset?.totalSeconds, it.heartRateVariabilityMillis, it.metadata.dataOrigin.packageName)) }
                            token = r.pageToken
                        } while (token != null)
                    }
                    else -> return@launch call.reject("unknown sample type: $type")
                }
                call.resolve(JSObject().put("samples", out))
            } catch (e: SecurityException) {
                call.reject("Permission missing for $type", "HC_PERMISSION", e)
            } catch (e: Exception) {
                call.reject(e.message ?: "Health Connect read failed", "HC_ERROR", e)
            }
        }
    }

    private fun sample(t: Instant, offsetSec: Int?, value: Double, app: String): JSObject {
        val o = JSObject().put("t", t.toEpochMilli()).put("value", value).put("app", app)
        if (offsetSec != null) o.put("offset", offsetSec)
        return o
    }
}
