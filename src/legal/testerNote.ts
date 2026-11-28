// The tester note shown before a new account can be used.
// Changing the text in substance? Raise NOTE_VERSION: every user is then asked to agree again.
export const NOTE_VERSION = '2026-10-25'

export interface Note { title: string; intro: string; sections: [string, string[]][]; consent: string; agree: string; decline: string; declined: string; lang: string }

export const NOTE: Record<'de' | 'en', Note> = {
  de: {
    lang: 'Deutsch',
    title: 'Hinweise für Tester',
    intro: 'Schön, dass du die App testest. Sie ist ein privates Projekt, kostenlos und noch in der Testphase. Bevor du Daten eingibst, lies bitte kurz, was mit ihnen passiert.',
    sections: [
      ['Welche Daten gespeichert werden', ['Alles, was du selbst eingibst: Körperwerte, Ernährung, Training, Nahrungsergänzung und Medikamente, Blutwerte, Schlaf, Notizen. Das sind **Gesundheitsdaten**. Dazu deine E-Mail-Adresse und dein Passwort, das nur verschlüsselt (als Hash) gespeichert wird; ich kann es nicht sehen.']],
      ['Wo sie liegen', [
        'Auf deinem Gerät im Browser, damit die App auch offline funktioniert.',
        'In einer Datenbank bei Supabase in **Frankfurt (EU)**. Supabase ist ein US-Unternehmen, der Server steht in Deutschland.',
        'In **verschlüsselten nächtlichen Backups** auf meinem Webspace (Deutschland). Den Schlüssel habe nur ich.',
        'E-Mails (Einladung, Passwort) verschickt der Dienst Brevo (Frankreich).',
      ]],
      ['Wer Zugriff hat', ['Jede Person sieht in der App nur ihre eigenen Daten. Unter **More → Settings → Encryption** kannst du eine **Ende-zu-Ende-Verschlüsselung** einschalten: Deine Daten sind dann nur auf deinen entsperrten Geräten lesbar, und niemand sonst, auch ich nicht, kann sie entschlüsseln. Verlierst du Passphrase und Wiederherstellungsschlüssel, sind die Daten für alle verloren. Ohne Verschlüsselung kann ich deine Daten in der Datenbank **technisch** einsehen. Ich schaue sie mir nicht an, außer du bittest mich, einen Fehler zu untersuchen. Ich gebe sie an niemanden weiter und werte sie nicht aus.']],
      ['Testphase', ['Die App kann Fehler haben. Unter **More → Settings → Export** kannst du jederzeit alle deine Daten als Datei sichern. Wenn dir etwas auffällt, egal wie klein, sag es mir.']],
      ['Löschen', ['Eine kurze Nachricht genügt. Ich lösche dann dein Konto und alle deine Daten aus der Datenbank. Die täglichen Backups werden innerhalb von 7 Tagen überschrieben; aus den monatlichen Archiv-Backups entferne ich deine Daten auf Wunsch ebenfalls.']],
      ['Kontakt', ['Antworten auf die Einladungs-E-Mail landen bei mir.']],
    ],
    consent: 'Ich habe diese Hinweise gelesen und bin einverstanden, dass die Gesundheitsdaten, die ich in die App eingebe, wie beschrieben gespeichert und verarbeitet werden. Ich kann mein Einverständnis jederzeit widerrufen; meine Daten werden dann gelöscht.',
    agree: 'Weiter',
    decline: 'Nicht einverstanden',
    declined: 'Dein Konto bleibt ungenutzt. Wenn du es löschen lassen möchtest, antworte einfach auf die Einladungs-E-Mail.',
  },
  en: {
    lang: 'English',
    title: 'Notes for testers',
    intro: 'Thank you for testing the app. It is a private project, free of charge and still in its test phase. Before you enter any data, please take a minute to read what happens to it.',
    sections: [
      ['What is stored', ['Everything you enter yourself: body measurements, food, training, supplements and medication, blood values, sleep, notes. This is **health data**. In addition, your email address and your password, which is stored only in encrypted form (as a hash); I cannot see it.']],
      ['Where it is stored', [
        'On your device, in the browser, so the app also works offline.',
        'In a database run by Supabase in **Frankfurt (EU)**. Supabase is a US company; the server is located in Germany.',
        'In **encrypted nightly backups** on my web space (Germany). Only I hold the key.',
        'Emails (invitation, password) are sent by the service Brevo (France).',
      ]],
      ['Who has access', ['In the app, every person sees only their own data. Under **More → Settings → Encryption** you can switch on **end-to-end encryption**: your data is then readable only on your unlocked devices, and nobody else, including me, can decrypt it. If you lose both your passphrase and your recovery key, the data is lost for everyone. Without encryption, I can **technically** view your data in the database as the operator. I do not look at it unless you ask me to investigate a problem. I do not share it with anyone and do not analyse it.']],
      ['Test phase', ['The app may contain errors. Under **More → Settings → Export** you can save all your data as a file at any time. If you notice anything, however small, please tell me.']],
      ['Deletion', ['A short message is enough. I will then delete your account and all your data from the database. Daily backups are overwritten within 7 days; on request, I will also remove your data from the monthly archive backups.']],
      ['Contact', ['Replies to the invitation email reach me.']],
    ],
    consent: 'I have read these notes and agree that the health data I enter into the app is stored and processed as described. I can withdraw my consent at any time; my data will then be deleted.',
    agree: 'Continue',
    decline: 'I do not agree',
    declined: 'Your account stays unused. If you would like it deleted, simply reply to the invitation email.',
  },
}
