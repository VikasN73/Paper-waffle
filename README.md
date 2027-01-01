# Paper-waffle

Read newspaper PDFs on your phone: add a PDF or a Google Drive link, see the whole page and turn it with one swipe, zoom into a column, and share a clipping: tap Share, adjust the frame round an article, then send it as a picture. Saved papers open without internet.

## Morning papers

An optional, password-protected section for the owner. Each morning it saves Rajasthan Patrika (Udaipur), Dainik Bhaskar (Jaipur), and the Delhi editions of The Economic Times, The Times of India and Hindustan Times at full size, and deletes them after 3 days, on the server and on the phone. For one person's private reading: keep the password and the Blob store private. The papers belong to their publishers. Without the settings below, the section stays hidden.

## Set it up on Vercel

1. Merge the `morning-papers` branch into `main`. Vercel deploys it by itself.
2. Project > Settings > Environment Variables, add for Production:
   - `APP_PASSWORD`: what you type to open the app. Use a long one (12+ characters), used nowhere else.
   - `CRON_SECRET`: a long random string. You never type this again.
3. Project > Storage > Create Storage > Blob. Choose **Private** access and connect it to this project.
4. Deployments > latest > Redeploy, so the new settings take effect.
5. Open Paper-waffle on your phone, tap Sign in under Morning papers, then tap Get on a paper.

## Good to know

- Checks run around 6, 7, 8 and 10 am India time. On Vercel's free plan each can start up to half an hour either side.
- Each check only fetches papers that are still missing.
- Vercel opens InduPaper in a real browser and presses View, one paper per run. It does not disguise itself. If InduPaper refuses (`blocked` in the logs), stop and use another source.
- Ads and analytics are not loaded, so the job does not create false ad views for InduPaper.
- To change papers or editions, edit `lib/papers.js`.
- If papers stop arriving, see Project > Logs and filter by `/api/cron`. InduPaper has no official feed, so a change on their side can break this.
- `npm test` runs the tests.

## Licences

pdf.js (Apache 2.0) is in `vendor/`.

## Morning Alert
The **+** button has a Morning Alert switch. When it's on, the server sends an alert once papers are ready (from 6:30 India time, again when the rest arrive), and the phone starts saving them for offline reading. iPhones allow about 30 seconds per alert, so each alert saves what it can, then asks the server for another turn until everything is saved. Opening the app finishes anything left. The keys are made automatically and kept in the private Blob store.
