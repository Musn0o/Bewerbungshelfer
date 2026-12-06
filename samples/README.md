# Sample data

All names, addresses, URLs and documents are fictional and only for manual testing.

| File | Use it for |
| --- | --- |
| `master-letter.txt` | Paste into **Anschreiben → Step 1 → “Antwort der KI hier einfügen”**. It contains all five required placeholders. |
| `messy-ai-response.txt` | Paste into **Step 2 → “Antwort der KI hier einfügen”**, then click **“Firmen übernehmen”**. It contains three companies, markdown fences, chatter, bold markers and mixed key spellings. |
| `Unterschrift_Beispiel.png` | Upload as the optional signature in **Step 3**. |
| `Anschreiben_Beispiel.pdf` | Add to the **PDF-Kombinierer** (simulates an existing cover letter). |
| `Lebenslauf_Beispiel.pdf` | Add to the combiner (CV). |
| `Zeugnis_Beispiel.pdf` | Add to the combiner (certificate). |
| `Praktikumsbescheinigung_Beispiel.pdf` | Add to the combiner (certificate/internship confirmation). |
| `Foto_Beispiel.png` | Add to the combiner to test image → A4 conversion and thumbnails. |
| `Komprimierung_Beispiel.pdf` | ~1.8 MB noisy one-page PDF. Add it alone to the combiner, choose **“Unter 1 MB”** and create the PDF to test compression. |

The sample PDFs have different modification dates so **“Übliche Reihenfolge anwenden”** produces a visible order change.

## Suggested manual flow

1. Fill the profile with any fictional data.
2. Paste `master-letter.txt`; confirm “Alle Platzhalter sind vorhanden.”
3. Paste `messy-ai-response.txt` in step 2 and add the companies.
4. Open step 3, upload `Unterschrift_Beispiel.png`, check the live preview, download one letter and the ZIP.
5. Open the combiner, add the four PDFs and `Foto_Beispiel.png`, apply the suggested order, merge and download.
6. Repeat with only `Komprimierung_Beispiel.pdf`, target “Unter 1 MB”, and compare the before/after sizes.
7. Check the tracker entry that was created automatically, edit its status, export the CSV and create a backup.

Regenerate these files with:

```bash
node scripts/generate-samples.cjs
```
