import { type CvData, type Profile } from './types'

export function buildCvExtractPrompt(): string {
  return `Du bist eine erfahrene deutsche Personalreferentin und übersetzt Lebensläufe für Bewerbungen um Ausbildungsplätze in Deutschland.

Ich gebe dir gleich meinen bisherigen Lebenslauf, alte Notizen oder Stichpunkte – möglicherweise auf Deutsch, Englisch oder Arabisch. Extrahiere daraus alle vorhandenen Fakten und übersetze sie in formelles, professionelles Deutsch.

Wichtige Regeln:
- Erfinde NIEMALS Informationen. Ergänze keine Aufgaben, Abschlüsse, Daten, Zertifikate oder Arbeitgeber, die nicht ausdrücklich in meinen Angaben stehen.
- Wenn eine Angabe fehlt, lass das Feld leer oder schreibe UNBEKANNT.
- Übersetze Berufsbezeichnungen, Abschlüsse und Aufgaben in übliches deutsches Bewerbungsdeutsch.
- Staatsangehörigkeit immer als deutsches Adjektiv im Nominativ zurückgeben, z. B. „Ägyptisch“, „Deutsch“, „Syrisch“ – nicht „Egyptian“.
- Formuliere Aufgaben als kurze, konkrete Stichpunkte. Keine Floskeln.
- Datumsangaben immer als MM/JJJJ. Bei laufenden Tätigkeiten schreibe HEUTE ins BIS-Feld.
- Gib keine Erklärungen, Kommentare oder Markdown-Codeblöcke aus. Nur die Blöcke unten.
- Wiederhole ===BILDUNG===, ===BERUF===, ===SPRACHE=== und ===KENNTNIS=== für jeden Eintrag.

Ausgabeformat:

===LEBENSLAUF===
VORNAME: ...
NACHNAME: ...
STRASSE: ...
PLZ_ORT: ...
TELEFON: ...
EMAIL: ...
GEBURTSDATUM: MM/JJJJ
GEBURTSORT: ...
STAATSANGEHOERIGKEIT: ... (deutsches Adjektiv, z. B. Ägyptisch)
LAND: ...
FUEHRERSCHEIN: ...
SONSTIGE_KENNTNISSE: ...
INTERESSEN: ...

===BILDUNG===
INSTITUTION: ...
ABSCHLUSS: ...
VON: MM/JJJJ
BIS: MM/JJJJ
HINWEIS: ...

===BILDUNG===
...

===BERUF===
ARBEITGEBER: ...
ROLLE: ...
VON: MM/JJJJ
BIS: MM/JJJJ
PUNKTE:
- ...
- ...

===BERUF===
...

===SPRACHE===
SPRACHE: ...
NIVEAU: ...
ZERTIFIKAT: ...

===KENNTNIS===
KENNTNIS: ...
NIVEAU: ...

===INTERESSEN===
INTERESSEN: ...

===ENDE===

Meine bisherigen Angaben folgen jetzt:`
}

export function buildCvPolishPrompt(cv: CvData, profile: Profile): string {
  const entries = cv.experience.length
    ? cv.experience
        .map(
          (entry, index) => `Eintrag ${index + 1}
ARBEITGEBER: ${entry.employer || 'UNBEKANNT'}
ROLLE: ${entry.role || 'UNBEKANNT'}
VON: ${entry.startDate || 'UNBEKANNT'}
BIS: ${entry.endDate || 'HEUTE'}
PUNKTE:
${(entry.bullets.filter(Boolean).length ? entry.bullets.filter(Boolean) : ['UNBEKANNT'])
  .map((bullet) => `- ${bullet}`)
  .join('\n')}`,
        )
        .join('\n\n')
    : 'Keine Berufseinträge vorhanden.'

  return `Du bist eine erfahrene deutsche Personalreferentin. Verbessere die Formulierungen meiner Aufgaben im Lebenslauf.

Bewerber: ${profile.fullName || 'UNBEKANNT'}
Ziel: ${profile.targetJob || 'Ausbildung in Deutschland'}

Wichtige Regeln:
- Behalte ALLE Fakten unverändert: Arbeitgeber, Rolle, Zeiträume und konkrete Aufgaben dürfen nicht verändert oder ergänzt werden.
- Formuliere jeden Stichpunkt kürzer, konkreter und professioneller auf Deutsch.
- Verwende starke Verben, aber keine erfundenen Zahlen, Erfolge oder Verantwortlichkeiten.
- Gib für jeden vorhandenen Eintrag genau einen ===BERUF=== Block zurück, in derselben Reihenfolge.
- Keine Erklärungen, kein Markdown, keine zusätzlichen Einträge.

Ausgabeformat:

===BERUF===
ARBEITGEBER: ...
ROLLE: ...
VON: MM/JJJJ
BIS: MM/JJJJ
PUNKTE:
- ...
- ...

===ENDE===

Meine aktuellen Einträge:

${entries}`
}
