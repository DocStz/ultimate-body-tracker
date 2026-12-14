// The short notice a new account agrees to before it can be used: what is stored, where, who can read it.
// The full text is the privacy notice on the website. Changing the notice in substance? Raise NOTE_VERSION:
// every user is then asked to agree again.
export const NOTE_VERSION = '2026-12-14'
/** how the agreement is filed (record type consent) */
export const NOTE_DOCUMENT = 'privacy-notice'

/** Where the operator's legal pages live. Running your own instance: point these to your own pages. */
export const PRIVACY_URL = 'https://ubt.mobi/datenschutz.html'
export const IMPRINT_URL = 'https://ubt.mobi/impressum.html'

export interface Note {
  lang: string; title: string; intro: string; sections: [string, string[]][]
  consent: string; age: string; privacy: string; imprint: string
  agree: string; decline: string; declined: string; deleteAccount: string
}

export const NOTE: Record<'de' | 'en', Note> = {
  de: {
    lang: 'Deutsch',
    title: 'Bevor du anfängst',
    intro: 'UBT speichert, was du einträgst. Das meiste davon sind Gesundheitsdaten, und dafür verlangt das Gesetz deine ausdrückliche Einwilligung. Hier steht das Wichtigste in Kürze; die vollständige Datenschutzerklärung ist unten verlinkt.',
    sections: [
      ['Wer die App betreibt', ['Dr. Christian Stumpp, als Privatperson. Kontakt: **info@ubt.mobi**. Der Quellcode ist öffentlich; jede Person kann nachprüfen, was die App mit Daten tut.']],
      ['Was gespeichert wird', ['Alles, was du einträgst: Körperwerte, Ernährung, Training, Nahrungsergänzung und Medikamente, Blutwerte, Schlaf, Notizen. In der Android-App außerdem, was du ausdrücklich aus Health Connect importierst. Dazu deine E-Mail-Adresse und dein Passwort (als Hash, den niemand lesen kann).']],
      ['Wo es liegt', [
        'Auf deinem Gerät, damit die App auch offline funktioniert.',
        'In einer Datenbank in **Frankfurt am Main**.',
        'In **verschlüsselten nächtlichen Datensicherungen** in Deutschland, die nach spätestens 90 Tagen gelöscht sind.',
      ]],
      ['Wer es lesen kann', ['In der App siehst nur du deine Daten. Mit der **Ende-zu-Ende-Verschlüsselung** (More → Settings → Encryption) kann sie niemand sonst lesen, auch der Betreiber nicht. Ohne sie könnte der Betreiber sie technisch einsehen; er tut das nur, wenn du ihn bittest, einen Fehler zu untersuchen. Es gibt keine Werbung, kein Tracking und keine Auswertung deiner Daten.']],
      ['Du behältst die Kontrolle', ['Du kannst jederzeit alles als Datei exportieren (More → Settings → Export) und dein Konto mit allen Daten selbst löschen (More → Settings → Account). Das Löschen des Kontos ist zugleich der Widerruf deiner Einwilligung.']],
      ['Kein Medizinprodukt', ['UBT erfasst und zeigt an. Es stellt keine Diagnosen und gibt keine medizinischen Empfehlungen.']],
    ],
    consent: 'Ich willige ausdrücklich ein, dass die Gesundheitsdaten, die ich eintrage, wie hier und in der Datenschutzerklärung beschrieben gespeichert und verarbeitet werden. Ich kann die Einwilligung jederzeit widerrufen, indem ich mein Konto lösche.',
    age: 'Ich bin 16 Jahre oder älter.',
    privacy: 'Datenschutzerklärung',
    imprint: 'Impressum',
    agree: 'Weiter',
    decline: 'Nicht einverstanden',
    declined: 'Dein Konto bleibt ungenutzt. Du kannst dich abmelden oder das Konto gleich löschen.',
    deleteAccount: 'Konto löschen',
  },
  en: {
    lang: 'English',
    title: 'Before you start',
    intro: 'UBT stores what you enter. Most of it is health data, and for that the law asks for your explicit consent. Here is the short version; the full privacy notice is linked below.',
    sections: [
      ['Who runs the app', ['Dr. Christian Stumpp, as a private individual. Contact: **info@ubt.mobi**. The source code is public; anyone can check what the app does with data.']],
      ['What is stored', ['Everything you enter: body measurements, food, training, supplements and medication, blood values, sleep, notes. In the Android app, also what you explicitly import from Health Connect. In addition, your email address and your password (as a hash that nobody can read).']],
      ['Where it is stored', [
        'On your device, so the app also works offline.',
        'In a database in **Frankfurt am Main, Germany**.',
        'In **encrypted nightly backups** in Germany, which are deleted after 90 days at the latest.',
      ]],
      ['Who can read it', ['In the app, only you see your data. With **end-to-end encryption** (More → Settings → Encryption) nobody else can read it, including the operator. Without it, the operator could technically view it; he does so only if you ask him to investigate a problem. There is no advertising, no tracking and no analysis of your data.']],
      ['You stay in control', ['You can export everything as a file at any time (More → Settings → Export) and delete your account with all its data yourself (More → Settings → Account). Deleting the account also withdraws your consent.']],
      ['Not a medical device', ['UBT records and displays. It makes no diagnoses and gives no medical advice.']],
    ],
    consent: 'I explicitly consent to the health data I enter being stored and processed as described here and in the privacy notice. I can withdraw this consent at any time by deleting my account.',
    age: 'I am 16 or older.',
    privacy: 'Privacy notice',
    imprint: 'Impressum',
    agree: 'Continue',
    decline: 'I do not agree',
    declined: 'Your account stays unused. You can sign out, or delete the account right away.',
    deleteAccount: 'Delete account',
  },
}
