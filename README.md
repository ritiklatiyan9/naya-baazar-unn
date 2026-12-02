# Naya Baazar

The homepage introduces Naya Baazar in Unn, Shamli. **Map Layout** in the header opens the interactive floor plans, with dimensions and availability for all 216 shops in the supplied drawing. The site also includes a 3D model, 16 architectural renders and a video walkthrough.

## Shop bookings

The map uses Main Account Software inventory for all 216 shops. It refreshes every two seconds while visible and when the tab comes back into focus. Green shops are available, yellow shops have a verified payment awaiting approval, and red shops are booked. A temporary checkout hold appears grey until payment succeeds or the hold expires.

Visitors select a shop and pay the amount set by a Super Admin in **Website Payment Amount** in Main Account Software. If a UPI QR expires, visitors can close Razorpay and choose **Get a fresh QR** on the booking screen. Accounts checks the original Razorpay order before reopening checkout. Verified payments go to Kuldeep Tomar for approval in **Plot Payments**.

## Deploy to Vercel

1. Import the project repository into Vercel. Use the folder containing this README and `package.json` as the **Root Directory**. This is `naya-baazar` when importing the containing workspace, or `.` when importing this folder as the repository.
2. Select the **Next.js** preset and Node.js **24.x**. The included `vercel.json` runs `npm run build:vercel`. Keep the default output directory.
3. The public `nayabaazar.com` domains use the production Accounts API by default. To connect a preview or override the API origin, set the server-side `ACCOUNTS_API_URL` for that environment in **Settings → Environment Variables**.
4. Deploy after the Accounts API booking routes are available. Open **Map Layout** and confirm the displayed inventory matches **Plot Payments** for Naya Baazar Unn Commercial.

## Run the Vercel application locally

Use Node.js 24 and npm. From the project folder, run `npm ci`. Start the development server with `npm run dev:vercel`. The default Accounts API is `http://127.0.0.1:8000`. Set `ACCOUNTS_API_URL` in your shell environment or an ignored `.env.local` file to use another Accounts API. Set it explicitly when running a production build locally.

```sh
npm run build:vercel
npm run start:vercel
```

For the Worker, build with `npm run build` and preview with `node scripts/preview.mjs`. Use `node scripts/preview.mjs dev` for development. Set the `ACCOUNTS_API_URL` binding on a deployed Worker.
