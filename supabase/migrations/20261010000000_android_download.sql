-- Private download of the Android app for signed-in users.
--
-- The private storage bucket "android" holds the APK (ubt-latest.apk) and its metadata (latest.json),
-- both uploaded by the release pipeline. Signed-in users may READ the files in the bucket "android" (the app creates a link valid for 10 minutes).
-- Nobody but the release pipeline (secret key) can write; anonymous visitors can do nothing.

create policy "Signed-in users download the Android app"
  on storage.objects for select to authenticated
  using (bucket_id = 'android');

insert into storage.buckets (id, name, public)
  values ('android', 'android', false)
  on conflict (id) do nothing;
