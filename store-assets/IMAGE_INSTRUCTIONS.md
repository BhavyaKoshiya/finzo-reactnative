# LoanPilot: new Play Store screenshots and feature graphics

Make two sets of images in the same style as IdolBuzz and Makaan Plan, then replace the old ones in Play Console.

| Set | Shown to | Currency | Save to |
|---|---|---|---|
| Main | All countries | $ | `store-assets/play/main/` |
| India | India | ₹ | `store-assets/play/india/` |

Each set has 8 screenshots and 1 feature graphic. Keep the old files in `store-assets/screenshots/` until the new ones are live.

## 1. Style

Open these first and match them:

- IdolBuzz: `/Users/bhavyakoshiya/Documents/RNApps/PrankCall/store/screenshots/` and `store/feature-graphic.png`
- Makaan Plan: `/Users/bhavyakoshiya/Documents/RNApps/Makaan AI/MakaanPlan/store/screenshots-new/` and `store/feature-graphic-new.png`

What they share:

- **Background:** white fading to very light grey-blue (`#FFFFFF` to `#EDF2FA`). Not the full blue background of the old LoanPilot images.
- **Ribbon:** one thick, glossy ribbon that flows from each screenshot into the next. Draw all 8 on one 8640 × 1920 board, then cut it.
- **Title:** two centred lines in Archivo, colour `#0B1220`. Small line: 80 px, medium weight. Big line: 104–146 px, extra bold and extra wide.
- **Phone:** large, tilted, realistic 3D iPhone-style frame, often running off the edge. Use Makaan's frame. No flat, straight phones.
- **White pills:** 1–3 per image, slightly rotated, with an icon and 1–4 words.
- **Dark card:** at most one per image (`#111A2C`), with a round icon, one big fact and one small line.
- **Small details:** a few black four-point stars and one or two glossy balls.
- **Variety:** move the title below the phone on 2 or 3 images, and change the phone's angle and size.

LoanPilot's own colours, so it doesn't look like a copy of Makaan Plan:

- Ribbon and icons: LoanPilot blue, `#0047D6` to `#1A66EB`
- Balls and coins: yellow, `#FFC72C`
- Money saved: green, `#10B981`

## 2. Take the app captures

Use the Pixel 9 Pro emulator (1280 × 2856), light theme. The builder expects this size. Set the currency in Profile > Currency.

Enter this home loan:

| Field | Main | India |
|---|---|---|
| Loan name | My Home Loan | My Home Loan |
| Original amount | $267,000 | ₹35,00,000 |
| Outstanding | $250,000 | ₹32,30,000 |
| Interest rate | 6.5% | 8.5% |
| Monthly EMI | $1,688 | ₹30,374 |
| Original tenure | 30 years | 20 years |

The app's own calculation code gives these results:

| Test | Main | India |
|---|---|---|
| One extra payment | $10,000 saves **$36,984.06**, 28 months sooner | ₹1,00,000 saves **₹2,88,605.90**, 13 months sooner |
| Extra every month | $200 saves **$64,931.94**, 5 yrs 7 mos earlier | ₹5,000 saves **₹8,06,435.41**, 4 yrs 3 mos earlier |

If the screen shows another number, stop and check what was entered. The number in the title must match the screen.

Take the captures in this order, because later steps change the numbers:

1. `simulator`: Prepayment Simulator, Reduce Tenure, with the savings box visible
2. `simulator-emi`: the same payment with Reduce EMI selected
3. `planner`: Payoff Planner, Extra Monthly
4. `reminder`: the reminder settings
5. `calculators`: Calculators tab, loan section
6. `privacy`: Privacy & Local Data, with only the "Private by Design" and "Stays on This Device" cards. Leave out the Firebase text.
7. `details`: record a few payments first, so "Interest Paid" is not 0
8. `loans`: add a car loan and an education loan first, so My Loans shows three

Every capture:

- No ads, not even test ads. Never tap a real ad.
- No keyboard, popup or notification.
- Only made-up names, banks and account numbers.
- No half-cut heading under the top bar.

## 3. The 8 screenshots

Files: `1-save.png` to `8-private.png`, 1080 × 1920.

### Main ($)

| # | Small line | Big line | Capture | Pills and dark card |
|---|---|---|---|---|
| 1 | Pay $10,000 extra, | Save $36,984 | simulator | Card: "28 months sooner / Same monthly payment". Pill: "Not a lender" |
| 2 | Add $200 a month, | 5 Years Sooner | planner | Card: "$64,932 / Less interest". Pill: "+$200 a month" |
| 3 | All your loans | In One Place | loans | Pills: Home, Car, Education |
| 4 | Finish sooner or | Pay Less Monthly | simulator-emi | Dark switch: "Finish sooner / Lower payment" |
| 5 | Payment due? Get | A Reminder | reminder | Card: "Due in 3 days / My Home Loan". Pill: "You pick the time" |
| 6 | Know your | Payoff Date | details | Card: the payoff date shown in the app |
| 7 | Every loan | Calculator | calculators | Pills: Home, Car, Personal, Business |
| 8 | No sign-up. | Stays Private | privacy | Card: "On your phone / Your loan details stay here" |

### India (₹)

| # | Small line | Big line | Capture | Pills and dark card |
|---|---|---|---|---|
| 1 | Prepay ₹1 lakh, | Save ₹2.88 Lakh | simulator | Card: "13 months sooner / Same EMI". Pill: "Not a lender" |
| 2 | Add ₹5,000 a month, | 4 Years Sooner | planner | Card: "₹8.06 lakh / Less interest". Pill: "+₹5,000 a month" |
| 3 | All your loans | In One Place | loans | Pills: Home loan, Car loan, Education loan |
| 4 | Reduce EMI or | Reduce Tenure? | simulator-emi | Dark switch: "Reduce tenure / Reduce EMI" |
| 5 | EMI due? Get | A Reminder | reminder | Card: "EMI due in 3 days / My Home Loan". Pill: "You pick the time" |
| 6 | Know your | Debt-Free Date | details | Card: the payoff date shown in the app |
| 7 | EMI, SIP, FD, GST | Calculators | calculators | Pills: EMI, SIP, FD, GST |
| 8 | No sign-up. | Stays Private | privacy | Card: "On your phone / Your loan details stay here" |

On image 1, add small text at the bottom: "Example. Figures are estimates."

## 4. Feature graphics

Files: `feature-graphic.png` in each folder, 1024 × 500.

- Same style as the screenshots: light background, blue ribbon, two-line title on the left.
- **Main:** "Plan your loan" / "Down to $0"
- **India:** "Plan your loan" / "Down to ₹0"
- **Right side:** large, glossy 3D "$0" or "₹0" with a few yellow coins, and one dark card in front: "$36,984 / Interest saved" or "₹2.88 lakh / Interest saved".
- **Pills:** "Extra payments", "Reminders", "Payoff date" for main. "Part payment", "EMI reminders", "Debt-free date" for India.
- No phone and no app icon. Google advises against both here.
- Keep text and the main picture away from the edges.

## 5. Build the images

Reuse Makaan Plan's builder. Copy it, and don't change the original:

`/Users/bhavyakoshiya/Documents/RNApps/Makaan AI/MakaanPlan/store/source/` to `store-assets/source/`

- **Keep:** `board.mjs`, `build.mjs`, `build.sh`, `feature.mjs`, `phone3d.mjs`, `phone.src.mjs`, `phone.html`, `shoot.mjs`, `renders.mjs`, `fonts/`
- **Remove:** `gen.mjs`, `house.html`, `house.js.src.mjs`, everything in `cap/`, and the house steps in `build.sh`, `renders.mjs` and `feature.mjs`
- **Add:** captures in `cap/main/` and `cap/india/`, one text list per set, and a step that draws the 3D "$0" / "₹0" and coins
- **Output:** the two folders at the top of this file

Don't run `scripts/make_store_assets.py`. It writes over the old first screenshot and the Google Ads images.

Don't change or commit the unfinished ad work already in the project.

## 6. Check before uploading

- [ ] Screenshots are 1080 × 1920 and feature graphics 1024 × 500, PNG with no transparency, under 8 MB each
- [ ] Every number in a title, pill or card matches the app
- [ ] No ₹ or "lakh" anywhere in the main set, and no $ in the India set
- [ ] Titles can be read when the image is 200 px wide
- [ ] Each title takes up less than 20% of the image
- [ ] The ribbon lines up from one screenshot to the next
- [ ] No text is covered or cut off by a pill, card or edge
- [ ] None of these words: Best, #1, Top, New, Free, Discount, Sale, Download now
- [ ] Nothing that sounds like a loan offer: get a loan, instant approval, low interest rates
- [ ] The first 3 screenshots show the real app

Look at both sets next to IdolBuzz and Makaan Plan. If they look flatter or plainer, fix that before uploading.

## 7. Replace them in Play Console

Do India first, so Indian visitors never see the $ images.

**India page**

1. Open LoanPilot, then Grow users > Store presence > Store listings.
2. Choose Create store listing > Create a new listing.
3. Name it "India", choose Country/Region, and select India only.
4. Paste the India title, short description and full description.
5. Upload the app icon, the India feature graphic and the 8 India screenshots in order.
6. Save.

**Main page**

1. Open Grow users > Store presence > Main store listing.
2. Paste the main title, short description and full description.
3. In Graphics, download any live image you want to keep.
4. Replace the feature graphic with the main one.
5. Remove all old phone screenshots, then upload the 8 main ones in order.
6. If there are tablet screenshots with ₹, replace or remove them too.
7. Save.

**Publish**

1. If the listing has other languages, check that they don't still show the old images.
2. Write down today's store visitors and downloads.
3. Send both pages for review together.
4. When they are live, open the store page on a phone in India. Check the main page with Play Console's preview.
5. Compare the numbers after 3–4 weeks. Don't change the images again before then.

Alt text for the feature graphic: "LoanPilot loan calculator showing interest saved by paying extra on a loan"
