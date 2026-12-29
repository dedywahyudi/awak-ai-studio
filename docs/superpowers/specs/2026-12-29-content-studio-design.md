# Content studio for Instagram and TikTok in /admin

Status: approved by the owner on 2026-12-29, built the same day. Step 4 of 4.

## Why
Posting regularly fails on two things: thinking of what to say, and making it look decent. From one topic the studio
prepares an Instagram carousel and a TikTok script. The owner edits, approves and schedules. Nothing goes out unseen.

## Today
- **Media Sosial** (`/admin/sosial`) posts one image with a caption to Instagram and a Facebook Page on schedule, after
  approval. There is no AI, no carousel and no TikTok.
- An optional n8n workflow drafts Instagram, TikTok and carousel text from a published blog post. The result is only
  emailed and stored; no screen shows it.
- **The blog is offline** (`app/_blog`). Articles can be written in Tulisan, but nobody can read them on the site.
- There is a topic list in the database (`content_topics`), used only by n8n.

## What TikTok allows (checked 2026-12-29)
TikTok's [content sharing guidelines](https://developers.tiktok.com/doc/content-sharing-guidelines) name "a utility tool
to help upload contents to the account(s) you or your team manages" as not acceptable. An app without TikTok's audit can
only post privately. So this admin cannot get normal automatic posting to TikTok, and the design does not depend on it:
the studio prepares everything, reminds the owner at the planned time, and the owner posts in the TikTok app.

## Approaches
1. **Studio inside Media Sosial (chosen).** Reuses the approval, schedule, posting and AI connection
   that already work. Instagram and Facebook go out by themselves, TikTok by hand.
2. **Extend the n8n workflows.** No new screens, but it needs a separate server, starts from a published article while
   the blog is offline, and leaves editing to email and the Supabase dashboard.
3. **A paid scheduling service such as Buffer or Metricool.** Some can post to TikTok automatically, but it is a monthly
   cost and a second place to work. It can still be added later for TikTok only, using the texts from this studio.

## What the owner sees
Inside **Media Sosial**, usable on a phone:

```
Media Sosial                       [Buat dengan AI]  [Posting Baru]
------------------------------------------------------------------
Buat dengan AI
  Topik       [ Balas chat pelanggan lebih cepat          ]
  Catatan     [ facts, example or offer to use (optional) ]
  Buat        [x] Instagram  [x] TikTok  [ ] Artikel web
  [Tulis Draf]
  Ide tersimpan: ...  [Pakai]  [Hapus]      [Sarankan 5 Ide]
------------------------------------------------------------------
Konten: Balas chat pelanggan lebih cepat
  Instagram   slides 1 to 6 with a live picture of each, caption, hashtags
              [Tulis Ulang]  [Setujui dan Jadwalkan]
  TikTok      script (opening, three points, closing), caption, planned time
              [Tulis Ulang]  [Salin Naskah]  [Unduh Gambar Slide]  [Tandai Terposting]
```

- **Instagram:** 5 to 7 slides, each a title and a short text, on the brand's own background with the logo. The pictures
  are made from the text, 1080 x 1350. No AI-generated pictures. Slides can be edited, moved, added and removed (2 to 10).
- **Facebook Page:** can be ticked as today; it gets the same pictures and caption as one post.
- **TikTok:** a spoken script of 30 to 45 seconds to record, plus a caption. The same slides can be downloaded and posted
  in TikTok as a photo post. At the planned time the owner gets one email with a link to the texts.
- **Artikel web:** off by default. It makes a draft in Tulisan, with a note that the blog is offline.
- **Tulis Ulang** takes an optional instruction ("lebih santai") and rewrites only that part, after a confirmation when
  it would replace edited text.
- Posts made by hand keep working exactly as now.

## What the AI may use
- The topic, the owner's note, the site's services and FAQ, and the published project descriptions. Nothing else.
- It follows the existing brand voice: "Anda", no emoji, no invented numbers, clients, results or promises.
- Anything it cannot support is marked `[PERLU DIVERIFIKASI: ...]`. A post with such a mark cannot be approved.
- A check in code, not in the prompt, points out amounts of money, percentages and other numbers that are not in the
  topic, note or site content. The owner must tick "Sudah saya periksa" before approving.

## Behaviour that must hold
- Nothing is posted without the owner's approval of exactly the pictures and caption that go out. Changing anything
  after approval returns the post to draft.
- Every channel posts at most once. If Meta does not answer, it shows as uncertain and is never repeated by itself.
- If one picture of a carousel fails, nothing is posted.
- If the AI fails or stops halfway, the topic and note are kept, and nothing half-written is saved.
- Pressing Tulis Draf twice makes one set of drafts.
- One TikTok reminder per planned time. TikTok is never shown as posted until the owner marks it.
- Without an AI key the studio says so, and posts can still be written by hand. Before the migration is run, Media
  Sosial works as it does today.
- Every page and action requires the admin login. The AI key stays on the server.

## Data (migration 0010)
- `social_posts`: add the slides, the list of pictures and the topic set it belongs to. The single picture stays for
  existing posts.
- A new table for topic sets (topic, note, chosen parts, link to the article draft), and one for TikTok items (script,
  caption, planned time, reminder sent, posted, link).
- `content_topics` holds the saved ideas. A topic used here is marked used, so n8n does not pick it again.
- Pictures go in the existing public `social` bucket, because Instagram fetches them by address.

## Limits
- Instagram crops every slide to the shape of the first, so all slides have one size.
- TikTok needs a few minutes of the owner's time per post. Reach and results are not read back from either platform.
- Each Tulis Draf, Tulis Ulang or Sarankan 5 Ide is one paid AI request; Artikel web adds a second one to Tulis Draf.

## Not in this step
AI pictures, video or voice, Reels and Stories, automatic posting to TikTok, statistics, replies to comments, LinkedIn,
bringing the blog back online, several brands.

## Checks before release
- Unit tests: number check, verification mark, slide limits, approval rules, AI answer in the wrong shape.
- Runner tests: carousel posts once, one failed picture posts nothing, no answer from Meta, one TikTok reminder.
- Local run on a phone-sized screen against stand-ins: topic to scheduled carousel, edit after approval, TikTok by hand.
- `npm run lint`, `typecheck`, `test` and `build`, also without settings, then one independent review.
- With the real accounts: one test carousel before relying on the schedule, including Facebook with several pictures.
