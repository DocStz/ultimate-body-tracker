// The tester note shown before a new account can be used.
// Changing the text in substance? Raise NOTE_VERSION: every user is then asked to agree again.
export const NOTE_VERSION = '2026-11-28'

export interface Note { title: string; intro: string; sections: [string, string[]][]; consent: string; agree: string; decline: string; declined: string; lang: string }

export const NOTE: Record<'de' | 'en', Note> = {
  de: {
    lang: 'Deutsch',
    title: 'Hinweise für Tester',
    intro: 'Schön, dass du die App testest. Sie ist ein privates Projekt, kostenlos und noch in der Testphase. Bevor du Daten eingibst, lies bitte kurz, was mit ihnen passiert.',
    sections: [
      ['Wer die App betreibt', ['Christian Stumpp, als Privatperson. Kontakt: **info@ubt.mobi**. Der Quellcode ist öffentlich auf GitHub (Projekt „ultimate-body-tracker“); jede Person kann nachprüfen, was die App mit Daten tut.']],
      ['Welche Daten gespeichert werden', ['Alles, was du selbst eingibst: Körperwerte, Ernährung, Training, Nahrungsergänzung und Medikamente, Blutwerte, Schlaf, Notizen. In der Android-App zusätzlich, was du ausdrücklich aus Health Connect importierst (z. B. Schritte, Puls, HRV). Das sind **Gesundheitsdaten**. Dazu deine E-Mail-Adresse und dein Passwort, das nur verschlüsselt (als Hash) gespeichert wird; ich kann es nicht sehen.']],
      ['Wo sie liegen', [
        'Auf deinem Gerät, damit die App auch offline funktioniert.',
        'In einer Datenbank bei Supabase in **Frankfurt (EU)**. Supabase ist ein US-Unternehmen, der Server steht in Deutschland.',
        'In **verschlüsselten nächtlichen Backups** bei meinem Webhoster All-Inkl (Deutschland). Den Schlüssel habe nur ich.',
        'E-Mails (Einladung, Passwort zurücksetzen) verschickt der Dienst Brevo (Frankreich) von noreply@ubt.mobi.',
      ]],
      ['Wer Zugriff hat', ['Jede Person sieht in der App nur ihre eigenen Daten. Unter **More → Settings → Encryption** kannst du eine **Ende-zu-Ende-Verschlüsselung** einschalten: Deine Daten sind dann nur auf deinen entsperrten Geräten lesbar, und niemand sonst, auch ich nicht, kann sie entschlüsseln. Verlierst du Passphrase und Wiederherstellungsschlüssel, sind die Daten für alle verloren. Ohne Verschlüsselung kann ich deine Daten in der Datenbank **technisch** einsehen. Ich schaue sie mir nicht an, außer du bittest mich, einen Fehler zu untersuchen. Ich gebe sie an niemanden weiter und werte sie nicht aus.']],
      ['Testphase und Fehler melden', ['Die App kann Fehler haben. Unter **More → Settings → Export** kannst du jederzeit alle deine Daten als Datei sichern. Fehler meldest du unter **More → Settings → Report a problem**, per E-Mail oder auf GitHub. **GitHub-Meldungen sind öffentlich**: Schreib dort keine Gesundheitswerte hinein und decke sie auf Screenshots ab.']],
      ['Löschen', ['Eine kurze Nachricht an info@ubt.mobi genügt. Ich lösche dann dein Konto und alle deine Daten aus der Datenbank. Die täglichen Backups werden innerhalb von 7 Tagen überschrieben; aus den monatlichen Archiv-Backups entferne ich deine Daten auf Wunsch ebenfalls.']],
      ['Deine Rechte', ['Du kannst Auskunft über deine Daten verlangen, sie berichtigen, löschen oder als Datei mitnehmen (Export) und dein Einverständnis jederzeit widerrufen. Beschweren kannst du dich bei einer Datenschutzaufsicht, zum Beispiel beim Landesbeauftragten für den Datenschutz Baden-Württemberg.']],
    ],
    consent: 'Ich habe diese Hinweise gelesen und willige ausdrücklich ein, dass die Gesundheitsdaten, die ich in die App eingebe, wie beschrieben gespeichert und verarbeitet werden. Ich kann meine Einwilligung jederzeit widerrufen; meine Daten werden dann gelöscht.',
    agree: 'Weiter',
    decline: 'Nicht einverstanden',
    declined: 'Dein Konto bleibt ungenutzt. Wenn du es löschen lassen möchtest, schreib eine kurze Nachricht an info@ubt.mobi.',
  },
  en: {
    lang: 'English',
    title: 'Notes for testers',
    intro: 'Thank you for testing the app. It is a private project, free of charge and still in its test phase. Before you enter any data, please take a minute to read what happens to it.',
    sections: [
      ['Who runs the app', ['Christian Stumpp, as a private individual. Contact: **info@ubt.mobi**. The source code is public on GitHub (project "ultimate-body-tracker"); anyone can check what the app does with data.']],
      ['What is stored', ['Everything you enter yourself: body measurements, food, training, supplements and medication, blood values, sleep, notes. In the Android app, also what you explicitly import from Health Connect (for example steps, heart rate, HRV). This is **health data**. In addition, your email address and your password, which is stored only in encrypted form (as a hash); I cannot see it.']],
      ['Where it is stored', [
        'On your device, so the app also works offline.',
        'In a database run by Supabase in **Frankfurt (EU)**. Supabase is a US company; the server is located in Germany.',
        'In **encrypted nightly backups** at my web host All-Inkl (Germany). Only I hold the key.',
        'Emails (invitation, password reset) are sent by the service Brevo (France) from noreply@ubt.mobi.',
      ]],
      ['Who has access', ['In the app, every person sees only their own data. Under **More → Settings → Encryption** you can switch on **end-to-end encryption**: your data is then readable only on your unlocked devices, and nobody else, including me, can decrypt it. If you lose both your passphrase and your recovery key, the data is lost for everyone. Without encryption, I can **technically** view your data in the database as the operator. I do not look at it unless you ask me to investigate a problem. I do not share it with anyone and do not analyse it.']],
      ['Test phase and reporting problems', ['The app may contain errors. Under **More → Settings → Export** you can save all your data as a file at any time. Report problems under **More → Settings → Report a problem**, by email or on GitHub. **Reports on GitHub are public**: do not write health values there, and cover them in screenshots.']],
      ['Deletion', ['A short message to info@ubt.mobi is enough. I will then delete your account and all your data from the database. Daily backups are overwritten within 7 days; on request, I will also remove your data from the monthly archive backups.']],
      ['Your rights', ['You can ask what data is stored about you, have it corrected or deleted, take it with you as a file (Export), and withdraw your consent at any time. You can complain to a data protection authority, for example the State Commissioner for Data Protection of Baden-Württemberg.']],
    ],
    consent: 'I have read these notes and explicitly consent to the health data I enter into the app being stored and processed as described. I can withdraw my consent at any time; my data will then be deleted.',
    agree: 'Continue',
    decline: 'I do not agree',
    declined: 'Your account stays unused. If you would like it deleted, send a short message to info@ubt.mobi.',
  },
}
