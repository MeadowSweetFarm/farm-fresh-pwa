/*!
 * Farm Fresh Montana — Verbal "Ask a Question" helper (ffm-v121)
 * Drop-in, zero-dependency module. Adds a floating "🎙️ Ask a Question" button that
 * listens to a spoken question (browser SpeechRecognition) and answers out loud
 * (speechSynthesis), backed by a built-in Farm Fresh Montana knowledge base.
 * A typed question works everywhere, including browsers without speech recognition.
 * Optional live AI answers come from /.netlify/functions/setup-helper only when the
 * local knowledge base is not confident AND an XAI_API_KEY is configured there.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.FFMVoiceHelp = api;
  if (typeof window !== 'undefined' && typeof document !== 'undefined' && window === root) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { api.mount(); });
    else api.mount();
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function () {
  'use strict';

  var AI_ENDPOINT = '/.netlify/functions/setup-helper';
  var CONFIDENT_SCORE = 6; // local match at/above this answers instantly, no network

  /* ------------------------------------------------------------------ *
   * Knowledge base. Answers use the exact tab and button names on the pages.
   * ------------------------------------------------------------------ */
  var TOPICS = [
    {
      id: 'load_product', title: 'Loading products',
      phrases: [['load a product', 8], ['load a new product', 9], ['load products', 7], ['loading products', 8], ['add a product', 8], ['add a new product', 9], ['new product', 6], ['add product', 7], ['create a product', 7], ['list a product', 7], ['upload a product', 6], ['enter a product', 6], ['import excel', 6], ['product photo', 4], ['add products', 7]],
      keywords: { load: 2, loading: 2, add: 2, new: 1, create: 2, product: 3, products: 3 },
      answer: 'To load a product, open the Products tab on your Producer Dashboard and tap + Add Product. Fill in the Product Image, Name, Price, Inventory, Min Stock Alert, Barcode, and Category, leave Taxable checked if sales tax applies, then tap Add. You can also use Import Excel to load several products at once.'
    },
    {
      id: 'digital_receipts', title: 'Checkout Digital Receipts & Customer Opt-In',
      phrases: [['digital receipt', 14], ['digital receipts', 14], ['text receipt', 14], ['text a receipt', 14], ['email receipt', 14], ['email a receipt', 14], ['send a receipt', 14], ['send receipt', 12], ['customer receipt', 12], ['receipt by text', 14], ['receipt by email', 14], ['marketing opt-in', 12], ['opt in', 6], ['farmstead specials', 10], ['notify me', 6]],
      keywords: { receipt: 5, receipts: 5, text: 2, email: 2, sms: 3, optin: 3 },
      answer: 'After a walk-in sale at Location Checkout, the Sale Complete screen shows the total paid and any change due, with an optional Send a digital receipt box. Enter the customer phone number for a text, their email, or both, and optionally their first name, then tap Send Receipt. Customers can check Notify me about farmstead specials and pop-up events to join the location customer list; the box starts unchecked and they can unsubscribe anytime. Cash receipts never show a Service Fee, because cash sales have zero processing fee. To skip the receipt, tap No Thanks, Next Customer, or use Print Receipt for a paper copy.'
    },
    {
      id: 'ai_product_listing', title: 'AI Product Listing Helper & photo barcodes',
      phrases: [['auto-fill from photo', 14], ['auto fill from photo', 14], ['ai product listing', 14], ['product listing helper', 14], ['add a product with a photo', 14], ['add product with photo', 12], ['product photo', 8], ['photo of my product', 10], ['photo barcode', 14], ['barcode photo', 14], ['scan a barcode with my camera', 12], ['picture of a barcode', 12], ['generate a barcode', 12], ['generate barcode', 12], ['auto-generated barcode', 12], ['automatic barcode', 10]],
      keywords: { photo: 3, picture: 2, camera: 2, autofill: 4, barcode: 2 },
      answer: 'To add a product with a photo, open the Products tab on your Producer Dashboard and tap + Add Product. Choose or take a product photo, then tap Auto-Fill from Photo. The helper fills in the product name and the best matching category, and suggests a description, so review them before saving. If the product has a barcode, tap Photo Barcode next to the Barcode box and photograph it. If it has no barcode, tap Generate, or leave Barcode blank, and a unique Farm Fresh Montana barcode is created when you save.'
    },
    {
      id: 'back_in_stock', title: 'Back in Stock Shopper Alerts',
      phrases: [['back in stock', 14], ['notify me', 12], ['notify me when back in stock', 16], ['sold out', 8], ['stock alert', 12], ['stock alerts', 12], ['waiting shoppers', 12], ['restock alert', 12]],
      keywords: { backinstock: 5, notify: 4, soldout: 3, alert: 3, alerts: 3, restock: 2 },
      answer: 'When a product is sold out on the Market page, shoppers can tap Notify Me When Back in Stock and enter an email, a phone number, or both. When the producer restocks that product with Add Production, or changes its inventory from zero to more than zero in Edit Product, waiting shoppers are automatically emailed and texted that it is back in stock. The producer sees a confirmation such as Production saved, notified 2 waiting shoppers. Hidden products stay hidden and do not send alerts.'
    },
    {
      id: 'inventory', title: 'Adding & updating inventory',
      phrases: [['add inventory', 9], ['adding inventory', 9], ['update inventory', 8], ['inventory', 4], ['restock', 7], ['add stock', 7], ['stock count', 6], ['out of stock', 6], ['add production', 8], ['on hand', 4], ['low stock', 5], ['how much inventory', 6]],
      keywords: { inventory: 4, stock: 3, restock: 4, production: 2, quantity: 2, quantities: 2 },
      answer: 'To add inventory, open the Add Production tab on your Producer Dashboard, enter how many units you are adding in the Add column for each product, and tap Save Production. The Inventory tab shows each product\'s On Hand, At Locations, and Pre-Delivery counts and the total inventory value. You can also correct a count by tapping Edit on a product in the Products tab and changing Inventory.'
    },
    {
      id: 'hide_product', title: 'Hiding & unhiding products',
      phrases: [['hide a product', 9], ['hide product', 8], ['hidden products', 7], ['unhide', 8], ['remove a product', 6], ['take a product off', 6], ['stop selling a product', 6]],
      keywords: { hide: 4, hidden: 4, unhide: 5 },
      answer: 'To hide a product, go to the Products tab, tap Edit on that product, and tap Hide. Hidden products move to Hidden Products at the bottom of the list, where you can tap Unhide to bring one back. Hidden products stay hidden and are left out of Bulk Price Change.'
    },
    {
      id: 'bulk_price', title: 'Bulk Price Change',
      phrases: [['bulk price', 9], ['bulk price change', 10], ['change all prices', 8], ['change prices', 6], ['update prices', 6], ['price change', 5], ['raise prices', 6], ['lower prices', 6], ['set individual prices', 8], ['save all', 5], ['prices by percent', 6], ['change my prices', 6], ['change the price', 5], ['edit prices', 6]],
      keywords: { bulk: 4, price: 2, prices: 3, raise: 2, increase: 2 },
      answer: 'On the Products tab, tap Bulk Price Change and pick how to adjust: Percent, Fixed Amount, or Set Individual Prices. For Percent or Fixed Amount, enter the amount, tap Preview, then Apply Changes. With Set Individual Prices, scroll through the list, edit any prices, and tap Save All. Hidden products stay hidden and are not changed.'
    },
    {
      id: 'market_specials', title: 'Building market specials',
      phrases: [['market special', 9], ['market specials', 9], ['build a special', 8], ['create a special', 8], ['weekly special', 7], ['special offer', 6], ['promotion', 5], ['promotions', 5], ['create promotion', 8], ['discount', 4], ['special', 4], ['specials', 4]],
      keywords: { special: 4, specials: 4, promotion: 4, promotions: 4, promo: 4, discount: 3, deal: 3, offer: 2 },
      answer: 'To build a market special, tap Marketing on your Producer Dashboard to open Create Promotion. Pick a Seasonal / Holiday Template, add a Headline, products, Discount Type and Discount Value, the Available From and Available Through dates, and the Fulfillment Type, then tap Save Promotion & Preview. Locations can print their promotions from Location Promotions & Display.'
    },
    {
      id: 'preorders', title: 'Preorder / Pre-Delivery setup',
      phrases: [['preorder', 8], ['preorders', 8], ['pre delivery', 7], ['predelivery', 7], ['set up preorders', 10], ['setup preorders', 9], ['allow pre-delivery', 8], ['pre delivery orders', 8], ['confirm an order', 5], ['advance orders', 6]],
      keywords: { preorder: 6, preorders: 6, predelivery: 6, advance: 3 },
      answer: 'To set up preorders, open the Settings tab on your Producer Dashboard and turn on Allow Pre-Delivery, then tap Save. Customers place a Pre-Delivery order and choose a pickup date, and it appears in your Pre-Delivery Orders tab under Pending Review. Tap Confirm and confirm the pickup date, and the customer is sent an email or text link to confirm the order and pay by card. After pickup, tap Picked Up. Cash is accepted only for in-person Location Checkout purchases; all online orders, Pre-Delivery orders, and Producer Drops are card-only.'
    },
    {
      id: 'recurring_preorders', title: 'Weekly / bi-weekly recurring pre-orders',
      phrases: [['recurring preorder', 16], ['recurring pre order', 16], ['recurring preorders', 16], ['weekly preorder', 16], ['weekly pre order', 16], ['biweekly', 12], ['bi weekly', 12], ['every 2 weeks', 12], ['standing order', 14], ['standing preorder', 16], ['repeat every week', 14], ['stop repeating', 12], ['repeat order', 10]],
      keywords: { recurring: 8, weekly: 6, biweekly: 6, standing: 6, repeat: 5, repeating: 5 },
      answer: 'Customers can make a Pre-Delivery order repeat by choosing Order Frequency: One-time order, Repeat every week, or Repeat every 2 weeks. Recurring orders show a Weekly or Every 2 Weeks badge in Pre-Delivery Orders on the Producer Dashboard. When the producer taps Picked Up on an active recurring order, the next order is queued automatically as Pending Review, 7 days later for weekly or 14 days later for every 2 weeks. The producer reviews it and taps Confirm to send the customer the normal confirm and pay link, so a card is never charged automatically for a future cycle. Stop Repeating pauses a standing order, and Resume Repeating starts it again. Cash is accepted only for in-person Location Checkout purchases; all online orders, Pre-Delivery orders, and Producer Drops are card-only.'
    },
    {
      id: 'marketing_flyers', title: 'Marketing templates & flyers',
      phrases: [['marketing flyer', 9], ['make a flyer', 8], ['create a flyer', 8], ['flyer', 6], ['flyers', 6], ['marketing template', 7], ['templates', 4], ['social post', 5], ['table tent', 6], ['design studio', 6], ['marketing', 3], ['poster', 4]],
      keywords: { flyer: 5, flyers: 5, template: 3, templates: 3, poster: 3, marketing: 3, seasonal: 2, holiday: 2, social: 2 },
      answer: 'To make a marketing flyer, tap Create Flyer or Marketing on your Producer Dashboard. Pick one of the 13 Seasonal / Holiday Templates, add your headline, offer, and featured products, and choose the Fulfillment Type. Your producer name and logo are added automatically with the Farm Fresh Montana footer. Then download a PNG, print an 8.5 by 11 flyer or 4 by 6 table tent, or copy the social post caption and link.'
    },
    {
      id: 'quick_launch', title: 'Quick Launch signup',
      phrases: [['how do i sign up', 9], ['sign up', 6], ['signup', 6], ['quick launch', 7], ['get started', 5], ['register', 4], ['join as a producer', 6], ['become a producer', 6], ['become a location', 6], ['set up a location', 6], ['setup guide', 6], ['what happens next', 7], ['create an account', 5], ['how to sign up', 9], ['onboarding', 5]],
      keywords: { signup: 4, register: 3, join: 2, onboarding: 4 },
      answer: 'Signing up with Quick Launch takes four steps. First, fill out the form and choose Producer, Location, or Both. Second, verify your email with the 6-digit code at the top of the Setup User Guide we email you. Third, confirm your physical street address and answer the legal registration documents question. Fourth, Admin reviews your setup and approves you to go live. If you want to share Farm Fresh Montana by text or social media, send the welcome link https://farmfreshmt.com/join.html, where visitors choose Shop Now as a customer, Host a Location, Start Selling as a producer, or Start Combined Setup.'
    },
    {
      id: 'both_setup', title: 'Combined Producer & Location setup',
      phrases: [['both a producer and location', 10], ['producer and location', 8], ['location and a producer', 8], ['location and producer', 8], ['be both', 8], ['both', 4], ['combined setup', 9], ['farm store', 6], ['farm girl', 6], ['also set up as a market location', 8]],
      keywords: { both: 4, combined: 4 },
      answer: 'Yes, you can be both a producer and a location. Choose Both, Producer and Location, on Quick Launch, or check Also set up as a Market Location in Step 1. One form, one password, one email verification code, and one address check set up both profiles, linked together at a 0% location fee, which is perfect for farm stores like Farm Girl. You still need your legal registration documents and Admin approval before going live.'
    },
    {
      id: 'legal_docs', title: 'Legal registration & Montana compliance',
      phrases: [['legal documents', 9], ['legal registration', 9], ['registration documents', 9], ['legal registration documents', 10], ['documents do i need', 7], ['cottage food', 7], ['food license', 6], ['compliance', 5], ['mca', 6], ['50-50-121', 7], ['market registration', 6], ['license', 3], ['registration', 3]],
      keywords: { legal: 4, registration: 3, documents: 3, document: 3, license: 3, licensing: 3, cottage: 4, compliance: 4, mca: 4, paperwork: 3 },
      answer: 'You need your Montana legal registration documents, such as a Cottage Food Registration, Food License, or Farmers Market Registration, and you cannot go live until they are added to your setup and approved by Admin. In Quick Launch Step 2, answer "Do you have your legal registration documents?" and you can upload the file later from the Compliance Documents section of your Settings tab. Farm Fresh Montana automatically logs the MCA 50-50-121 market registration records on each sale.'
    },
    {
      id: 'verification', title: 'Email verification & address check',
      phrases: [['verification code', 9], ['verify my email', 8], ['verify email', 8], ['6 digit', 7], ['six digit', 7], ['did not get the code', 8], ['didnt get the code', 8], ['resend', 6], ['physical address', 7], ['po box', 8], ['address validation', 7], ['rural address', 7], ['verify my address', 7], ['address', 3]],
      keywords: { verification: 4, verify: 3, code: 3, resend: 4, address: 3, rural: 3 },
      answer: 'Your 6-digit verification code is at the top of the Setup User Guide email we send after Step 1. Enter it in Step 2, or tap "Didn\'t get it? Resend code & guide" if it has not arrived. Then enter your physical street address, city, state, and ZIP; PO Boxes are not accepted. If a remote Montana farm or ranch address is not found, you can confirm it is a valid rural physical address.'
    },
    {
      id: 'admin_approval', title: 'Admin approval to go live',
      phrases: [['go live', 8], ['when do i go live', 10], ['admin approval', 9], ['approve a new signup', 10], ['approve', 5], ['approval', 5], ['pending approval', 9], ['approve and go live', 10], ['when will i be approved', 8], ['activate', 4], ['approved', 4]],
      keywords: { approve: 4, approval: 4, approved: 4, pending: 3, live: 3, activate: 3 },
      answer: 'New Quick Launch accounts stay pending and hidden from the storefront until Admin approves them. In Admin, open the Producers or Locations tab, find the signup under Pending Approval, check its registration status, and tap Approve & Go Live. The account is activated and they are emailed that they are live. Legal registration documents must be added before an account can go live.'
    },
    {
      id: 'checkout', title: 'Location Checkout — Cash & Card',
      phrases: [['run checkout', 9], ['checkout', 5], ['ring up', 6], ['make a sale', 6], ['point of sale', 6], ['walk-in pos', 6], ['take a payment', 6], ['cash or card', 6], ['card payment', 4], ['pay cash', 6], ['pay by card', 6], ['pay with card', 6]],
      keywords: { checkout: 5, pos: 4, sale: 2, sell: 2, ring: 3, payment: 2 },
      answer: 'To run checkout, open Location Checkout, also called Walk-In POS in Location Admin. Scan a barcode or tap products, or filter by the category buttons, then choose Cash or Card. Location Checkout is the only place cash is accepted; all online orders, Pre-Delivery orders, and Producer Drops are card-only. Cash sales have no processing fee, while card sales show a Service Fee, and on a phone tap Review & Charge to open the cart. Card payments are protected so the same Stripe payment is never recorded twice.'
    },
    {
      id: 'cash_fee', title: 'Cash sales & processing fee',
      phrases: [['cash sales have a processing fee', 12], ['cash processing fee', 10], ['processing fee on cash', 10], ['cash fee', 5], ['service fee', 5], ['processing fee', 5], ['card fee', 5], ['transaction fee', 4], ['fee for cash', 8], ['cash fee', 5], ['fees do i pay', 4], ['what fees', 4]],
      keywords: { processing: 3, fee: 1, fees: 1 },
      answer: 'No. Cash sales have zero processing fee; only card transactions have a processing fee, which shows as the Service Fee at checkout. The separate 0.25% admin fee applies to both card and cash sales. Cash is accepted only for in-person Location Checkout purchases; all online orders, Pre-Delivery orders, and Producer Drops are card-only.'
    },
    {
      id: 'sales_tax', title: 'Sales tax',
      phrases: [['sales tax', 9], ['tax calculated', 8], ['resort tax', 8], ['whitefish tax', 8], ['how much tax', 7], ['taxable', 6], ['tax', 3], ['taxes', 4]],
      keywords: { tax: 4, taxes: 4, taxable: 4, resort: 3, whitefish: 2 },
      answer: 'Sales tax is the Whitefish resort tax of 6%, charged only on products marked Taxable. Sales in other Montana cities have 0% sales tax. You can turn the Taxable box on or off when you add or edit a product.'
    },
    {
      id: 'payouts', title: 'Payouts, Stripe & the 0.25% admin fee',
      phrases: [['admin fee', 9], ['0.25', 8], ['quarter percent', 9], ['0.25%', 9], ['payouts', 5], ['payout', 5], ['get paid', 6], ['stripe', 5], ['stripe setup', 7], ['how do payouts work', 8], ['paid out', 5], ['disbursement', 4], ['disbursements', 4]],
      keywords: { payout: 4, payouts: 4, stripe: 4, disbursement: 3, disbursements: 3, paid: 2 },
      answer: 'Card payments go to the primary Stripe account, which pays out each producer\'s share, and you can follow the Stripe Setup Guide to connect your Stripe account. A 0.25% admin fee applies to both card and cash sales and is split between the producer and the location in proportion to their cut of the sale before the transaction fee. On card sales, the 0.25% stays in the primary Stripe account until the monthly payout. Producers can review their payouts on the Payouts and Disbursements tabs.'
    },
    {
      id: 'cash_where', title: 'Where cash is accepted',
      phrases: [['pay cash online', 14], ['cash online', 12], ['accept cash', 9], ['take cash', 8], ['cash for preorders', 14], ['cash for preorder', 14], ['cash for drops', 14], ['pay cash at pickup', 14], ['cash at pickup', 12], ['where can i pay cash', 14], ['where is cash accepted', 14], ['can customers pay cash', 14], ['can i pay cash', 12], ['cash payment option', 10]],
      keywords: {},
      answer: 'Cash is accepted only for in-person Location Checkout purchases, where cash sales have no processing fee. All online orders, Pre-Delivery orders, and Producer Drops are card-only, paid through the confirm and pay link.'
    },
    {
      id: 'payment_mode', title: 'Location Payment Mode (Accepted Payments)',
      phrases: [['payment mode', 12], ['accepted payments', 12], ['cash only', 10], ['card only', 10], ['cash and card', 8], ['cash & card', 8], ['only accept cash', 10], ['only accept cards', 10], ['only take cash', 10], ['only take cards', 10], ['cash only location', 12], ['card only location', 12]],
      keywords: {},
      answer: 'Each location can choose Cash and Card (Both), Card Only, or Cash Only for its in-person Location Checkout. Pick it during Quick Launch location setup, or change it anytime in Location Admin under Location Settings, Accepted Payments, then tap Save Accepted Payments. System Admin can also set it when adding or editing a location. At checkout, Card Only hides the Cash button and Cash Only hides the Card button and any Service Fee. Cash sales have no processing fee; only card sales have a Service Fee. Online orders, Pre-Delivery orders, and Producer Drops stay card-only.'
    },
    {
      id: 'cash_pickup', title: 'Cash pickup verification',
      phrases: [['cash pickup', 9], ['verify cash pickup', 10], ['who verifies cash pickup', 12], ['verifies cash', 8], ['verify pickup', 9], ['pick up cash', 7], ['cash owed', 6], ['collect cash', 5]],
      keywords: { pickup: 2, verifies: 3, verified: 2 },
      answer: 'Both the producer and the location can see the cash pickup amount. The location sees it under Cash Pickup Owed to Producers in Location Admin, which is read-only for the location. Only the producer verifies cash pickup, by tapping Verify Pickup on the Disbursements tab of the Producer Dashboard.'
    },
    {
      id: 'month_end', title: 'Month-End Cash Fee Billing',
      phrases: [['month end billing', 10], ['month-end billing', 10], ['month end', 7], ['month-end', 7], ['cash billing', 8], ['cash fee billing', 10], ['invoice', 5], ['invoices', 5], ['bill producers', 6], ['end of month', 6]],
      keywords: { invoice: 4, invoices: 4, billing: 4, bill: 3, monthly: 2 },
      answer: 'In Admin, open the Disbursements tab and find Month-End Cash Fee Billing. Choose the Billing month to see the cash 0.25% admin fee invoice amounts for producers and for locations. Tap Review & Send to check or edit an invoice, and it is emailed only when you tap Send Invoice.'
    },
    {
      id: 'barcodes', title: 'Barcode & QR labels',
      phrases: [['print barcodes', 9], ['barcode', 5], ['barcodes', 6], ['qr code', 6], ['qr codes', 6], ['print labels', 7], ['labels', 4], ['print qr', 8]],
      keywords: { barcode: 4, barcodes: 4, qr: 4, labels: 3, label: 3 },
      answer: 'On the Products tab of your Producer Dashboard, tap Print Barcodes or Print QR Codes to print labels for your products. If you leave Barcode blank when adding a product, one is generated automatically. At checkout, scan a product barcode in the scan box and tap Scan / Add.'
    },
    {
      id: 'transfer', title: 'Transfer to Location',
      phrases: [['transfer to location', 9], ['transfer products', 8], ['transfer inventory', 8], ['send products to', 6], ['deliver to location', 6], ['move stock', 5], ['transfer', 4]],
      keywords: { transfer: 5 },
      answer: 'To move stock to a market, open the Transfer to Location tab on your Producer Dashboard. Choose the location under Select Location, tap Load Products, enter the quantities to move, and tap Transfer to Location.'
    },
    {
      id: 'join_market', title: 'Joining a market location',
      phrases: [['join a market', 9], ['join a location', 8], ['request location', 8], ['find markets', 8], ['sell at a market', 7], ['sell at a location', 7], ['request to join', 7], ['request a location', 8]],
      keywords: {},
      answer: 'To sell at a market, open the Request Location tab on your Producer Dashboard, find the market under Find Markets, and tap Request to Join. The location approves the request and links you. Your linked markets and their fees appear on the Markets tab.'
    },
    {
      id: 'admin_manage', title: 'Managing producers & categories in Admin',
      phrases: [['add a producer', 8], ['add producer', 8], ['search producers', 8], ['search for producer', 8], ['search for a producer', 8], ['find producers', 6], ['find a producer', 7], ['add category', 8], ['add a category', 8], ['categories', 5], ['category icon', 6], ['add location', 6], ['add a location', 6]],
      keywords: { categories: 3, category: 2 },
      answer: 'In Admin, open the Producers tab and tap + Add Producer, or use the "Search for producer" box to find one. To add a market, open the Locations tab and tap Add Location. Open the Categories tab and tap Add Category; the checkout category icon is created automatically from the category name.'
    },
    {
      id: 'quick_launch_links', title: 'Sharing Quick Launch links',
      phrases: [['share quick launch', 10], ['quick launch link', 9], ['quick launch links', 9], ['share the signup link', 9], ['signup link', 7], ['copy link', 6], ['invite producers', 6], ['invite a producer', 6], ['join link', 7], ['welcome link', 7], ['text a link', 7], ['text the link', 7]],
      keywords: { share: 3, invite: 3, link: 2, links: 2 },
      answer: 'In Admin, the Producers and Locations tabs each have Quick Launch sharing buttons: Copy Link, Email Link, and Copy Social Post. Copy Link copies the Quick Launch link for email, and Copy Social Post gives you ready-made text with the link for a social media post. There are links for Producer, Location, and Both setups. To text or post one all-in-one link for customers, locations, and producers, share https://farmfreshmt.com/join.html. It shows a Farm Fresh Montana preview card, and visitors choose Shop Now, Host a Location, Start Selling, or Start Combined Setup.'
    },
    {
      id: 'customers', title: 'Customers & importing customers',
      phrases: [['import customers', 9], ['import customer', 8], ['customer list', 6], ['customer connections', 8], ['connect with customers', 6], ['add customers', 6], ['customers', 3], ['invite customers', 7]],
      keywords: { customers: 3, customer: 2, connections: 3 },
      answer: 'To import customers, tap Import Customers on your Producer Dashboard, upload your customer list under Upload Customer List, and tap Send Invitations. Customers can accept or decline producer and location connection requests on their Customer Connections page. In Admin, the Customers tab lets you search and manage customers.'
    },
    {
      id: 'login', title: 'Login & password help',
      phrases: [['forgot password', 9], ['forgot my password', 10], ['reset password', 9], ['reset my password', 9], ['password', 5], ['login', 5], ['cant log in', 8], ['cannot log in', 8]],
      keywords: { password: 4, login: 4 },
      answer: 'Log in with the email and password for your account. If you forgot your password, open the Reset Password page, enter your email, and tap Send Reset Link to get a reset link by email. New Quick Launch accounts use the email and password created in Step 1, and they can log in while waiting for Admin approval.'
    },
    {
      id: 'event_graphic', title: 'AI Event Graphic Builder',
      phrases: [['event graphic', 10], ['event graphics', 10], ['ai event graphic', 12], ['event graphic builder', 12], ['event flyer', 12], ['make an event flyer', 14], ['make a event flyer', 12], ['illustrated flyer', 12], ['scenic photo', 10], ['event poster', 9], ['location event graphic', 12]],
      keywords: { flyer: 2, graphic: 3, illustrated: 4 },
      answer: 'To make an event graphic, open Location Promotions and scroll to the AI Event Graphic Builder. Choose Illustrated Flyer for a boutique invitation with your arched location name, a centered illustration, and a day, date, and time bar, or Scenic Photo for a full Montana photo background. Enter the event title, date, time, location name, address, and highlights. The day of the week fills in from the date. Describe the illustration in a short phrase, such as festive hot cocoa mugs with whipped cream and gingerbread. Choose Flyer 4 by 5, Square, or Story, and for an Illustrated Flyer pick a background color such as Warm Sage, Soft Cream, Warm Linen, Harvest Blush, or Soft Sky. Tap Generate Event Graphic. You can edit the details and the preview updates, or tap Regenerate Artwork for a new picture. Then tap Download PNG or Share to Social Media.'
    },
    {
      id: 'social_media', title: 'Social media links & posting',
      phrases: [['post to social media', 10], ['social media', 7], ['social media links', 10], ['add my social media links', 10], ['where do i add my social media links', 10], ['facebook', 6], ['instagram', 6], ['tiktok', 6], ['post on facebook', 9], ['post on instagram', 9], ['share on social media', 9], ['post my storefront', 7], ['event graphic', 9], ['ai event graphic', 10]],
      keywords: { social: 3, facebook: 5, instagram: 5, tiktok: 5, twitter: 4, post: 1, share: 1 },
      answer: 'To add your social media links, producers open the Social Media tab or the Settings tab on the Producer Dashboard, and locations open Location Admin under Social Media. Enter your Facebook Page, Instagram, TikTok, X, and Website, then tap Save Social Links. To post, use the Post to Social Media card, edit the ready-to-post caption with your Farm Fresh Montana link, and tap Share, Facebook, Instagram, X, or Copy Post. Facebook and Instagram copy your caption so you can paste it into your post. Market specials and flyers can be posted the same way from the Social Media tab, Marketing, and Location Promotions. Locations can also use the AI Event Graphic Builder on Location Promotions to make an Illustrated Flyer or a Scenic Photo event graphic, then download the PNG or share it to social media. To share Farm Fresh Montana with customers, producers, and farmstead locations in one text or post, use the welcome link https://farmfreshmt.com/join.html, which shows a preview card that says Fresh. Healthy. Produced Right Here. and Supporting a Healthy Montana.'
    },
    {
      id: 'producer_drops', title: 'Producer Drops (scheduled drops & alerts)',
      phrases: [['post a drop', 12], ['producer drops', 12], ['producer drop', 11], ['create a drop', 11], ['schedule a drop', 11], ['launch drop', 11], ['launch a drop', 11], ['duplicate +1 week', 11], ['duplicate drop', 10], ['prep list', 10], ['pickup reminder', 10], ['storefront link', 10], ['drop alerts', 10], ['hotplate', 10]],
      keywords: { drop: 5, drops: 5, storefront: 4, prep: 4, reminder: 3, subscribers: 3 },
      answer: 'Open Producer Drops from your Producer Dashboard to schedule a drop with pickup windows and batch quantities for each product. Share your storefront link so customers can tap once to subscribe for text and email drop alerts. When you are ready, tap Launch Drop to notify subscribers, use Prep List to check off prepped items and customer notes, tap Send Tomorrow\'s Pickup Reminder the day before pickup, and use Duplicate +1 Week to clone the drop 7 days forward. Cash is accepted only for in-person Location Checkout purchases; all online orders, Pre-Delivery orders, and Producer Drops are card-only.'
    },
    {
      id: 'helper_close', title: 'Using & closing the Ask a Question helper',
      phrases: [['close the helper', 10], ['close helper', 10], ['how do i close this', 9], ['close this window', 8], ['how does the helper work', 9], ['voice helper', 8], ['ask a question button', 8], ['helper on checkout', 9]],
      keywords: { helper: 4, close: 3 },
      answer: 'The Ask a Question helper is on the setup, dashboard, and guide pages, such as Quick Launch, the Producer Dashboard, Location Admin, Admin, Marketing, and the User Guide. It is kept off checkout screens so the checkout buttons stay clear. To close it, tap the X button at the top of the helper window, tap Close Helper at the bottom, or tap outside the window. On a phone the window fits the screen so the close button stays visible.'
    },
    {
      id: 'help', title: 'What can I ask?',
      phrases: [['what can i ask', 10], ['what can you do', 9], ['help me', 4], ['help', 3]],
      keywords: {},
      answer: ''
    }
  ];

  var FALLBACK = 'I\'m not sure about that one yet. I can help with loading products, adding inventory, bulk price changes, market specials, Producer Drops, preorders, marketing flyers, Quick Launch signup, legal registration, checkout, cash and card fees, sales tax, payouts, cash pickup, and month-end billing, and social media posting. You can also ask how to share the welcome link https://farmfreshmt.com/join.html, or how to close this helper: tap the X at the top, tap Close Helper at the bottom, or tap outside the window. Try one of the questions below, or ask it another way.';

  /* ------------------------------------------------------------------ *
   * Text normalization + synonym expansion
   * ------------------------------------------------------------------ */
  var SYNONYMS = [
    [/\bpre[\s-]?orders?\b/g, ' preorder '],
    [/\bpre[\s-]?deliver(y|ies)\b/g, ' predelivery '],
    [/\bsign[\s-]?ups?\b|\bsigning up\b|\bsigned up\b/g, ' signup '],
    [/\b(one[\s-])?quarter (of a |of one )?percent\b|\b1\/4 ?(of a |of one )?percent\b|\b\.25 ?%|\b0\.25 ?%|\bpoint two five percent\b|\bquarter of a %/g, ' quarter percent admin fee 0.25 '],
    [/\b(promo|promos)\b/g, ' promotion '],
    [/\b(restocking|restocked)\b/g, ' restock '],
    [/\b(log ?in|logging in|sign ?in)\b/g, ' login '],
    [/\bwalk[- ]?in\b/g, ' walk-in pos '],
    [/\b(stock|stocks)\b/g, ' stock inventory '],
    [/\b(items?)\b/g, ' $1 product '],
    [/\b(paperwork|papers)\b/g, ' documents ']
  ];

  function normalize(text) {
    var s = String(text == null ? '' : text).toLowerCase();
    s = s.replace(/[\u2018\u2019\u02bc]/g, "'").replace(/'/g, '');
    s = s.replace(/[\u2013\u2014]/g, '-');
    SYNONYMS.forEach(function (pair) { s = s.replace(pair[0], pair[1]); });
    s = s.replace(/[^a-z0-9%.\-\/ ]/g, ' ').replace(/\s+/g, ' ').trim();
    return s;
  }

  function scoreTopic(topic, norm) {
    var padded = ' ' + norm + ' ';
    var score = 0;
    (topic.phrases || []).forEach(function (p) {
      var ph = normalize(p[0]);
      if (!ph) return;
      if (padded.indexOf(' ' + ph + ' ') !== -1) score += p[1];
      else if (ph.indexOf(' ') !== -1 && padded.indexOf(ph) !== -1) score += p[1] * 0.8;
    });
    var seen = {};
    norm.split(' ').forEach(function (w) {
      if (seen[w]) return; seen[w] = 1;
      if (topic.keywords && topic.keywords[w]) score += topic.keywords[w];
    });
    return score;
  }

  function pageName(page) {
    var p = String(page || '');
    try { if (/^https?:/i.test(p)) p = new URL(p).pathname; } catch (e) {}
    p = p.split('?')[0].split('#')[0];
    p = p.substring(p.lastIndexOf('/') + 1).toLowerCase();
    return p || 'home.html';
  }

  function findTopic(id) {
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].id === id) return TOPICS[i];
    return null;
  }

  /** Match a question to a topic. Returns { id, title, answer, score, confident, fallback }. */
  function answer(question, page) {
    var norm = normalize(question);
    if (!norm) return { id: 'fallback', title: 'How can I help?', answer: FALLBACK, score: 0, confident: false, fallback: true };
    var best = null, bestScore = 0;
    TOPICS.forEach(function (t) {
      if (t.id === 'help') return;
      var s = scoreTopic(t, norm);
      if (s > bestScore) { bestScore = s; best = t; }
    });
    var helpScore = scoreTopic(findTopic('help'), norm);
    if (helpScore >= 9 && helpScore > bestScore) {
      return { id: 'help', title: 'What can I ask?', answer: FALLBACK, score: helpScore, confident: true, fallback: true };
    }

    // Disambiguation using standing business rules.
    var hasCash = /\bcash\b/.test(norm);
    var hasProc = /processing|service fee|transaction fee|card fee/.test(norm);
    var hasAdmin = /admin fee|quarter percent|0\.25/.test(norm);
    if (/payment mode|accepted payments|cash only|card only|only (accept|take)s? (cash|cards?)|(cash|cards?) only/.test(norm) && !hasProc) { best = findTopic('payment_mode'); bestScore = Math.max(bestScore, 20); }
    if (hasCash && hasProc && !hasAdmin) { best = findTopic('cash_fee'); bestScore = Math.max(bestScore, 12); }
    if (hasAdmin && /month|invoice|bill/.test(norm)) { best = findTopic('month_end'); bestScore = Math.max(bestScore, 12); }
    if (/pickup|pick up/.test(norm) && hasCash) { best = findTopic('cash_pickup'); bestScore = Math.max(bestScore, 12); }
    if (hasCash && /(online|preorder|pre order|pre delivery|predelivery|drops?|pay cash at pickup|cash at pickup|where|accept cash|take cash|can (i|customers|shoppers|they) pay cash)/.test(norm) && !/verify|verification|owed|month|billing|invoice|processing|service fee|transaction fee/.test(norm)) { best = findTopic('cash_where'); bestScore = Math.max(bestScore, 18); }
    if (/\bboth\b/.test(norm) && /producer|location|farm store/.test(norm)) { best = findTopic('both_setup'); bestScore = Math.max(bestScore, 12); }
    if (/go live/.test(norm) && /legal|documents?|registration/.test(norm) && /need|without|require|before/.test(norm)) { best = findTopic('legal_docs'); bestScore = Math.max(bestScore, 12); }
    if (/quick launch/.test(norm) && /link|share|invite|social/.test(norm)) { best = findTopic('quick_launch_links'); bestScore = Math.max(bestScore, 12); }
    if (/join\.html|welcome link|join link|join page/.test(norm) || (/\b(text|share|post|send)\b/.test(norm) && /\blink\b/.test(norm) && !/quick launch|order|confirm|password|reset/.test(norm))) { best = findTopic('quick_launch_links'); bestScore = Math.max(bestScore, 12); }
    if (/helper/.test(norm) && /close|work|checkout|where/.test(norm)) { best = findTopic('helper_close'); bestScore = Math.max(bestScore, 12); }
    if (/facebook|instagram|tiktok|twitter|social media/.test(norm) && !/quick launch/.test(norm)) { best = findTopic('social_media'); bestScore = Math.max(bestScore, 12); }
    if (/receipt/.test(norm) && /text|sms|email|digital|send|customer|phone/.test(norm) && !/print/.test(norm) || /opt.?in/.test(norm) && /specials|pop.?up|marketing|customer|notify/.test(norm)) { best = findTopic('digital_receipts'); bestScore = Math.max(bestScore, 14); }
    if (/event graphic|event flyer|illustrated flyer|scenic photo|graphic builder/.test(norm) && !/social media links/.test(norm)) { best = findTopic('event_graphic'); bestScore = Math.max(bestScore, 14); }
    if (/auto.?fill from photo|product listing helper|ai product|photo barcode|barcode photo|(photo|picture|camera).*(product|barcode)|(product|barcode).*(photo|picture|camera)|generate (a )?barcode|auto.?generated barcode/.test(norm) && !/event graphic|event flyer/.test(norm)) { best = findTopic('ai_product_listing'); bestScore = Math.max(bestScore, 14); }
    if (/approve|approval|go live/.test(norm) && !(/legal|documents?/.test(norm) || (/registration/.test(norm) && /need|without|require/.test(norm)))) {
      if (!best || ['quick_launch', 'legal_docs', 'admin_approval', 'both_setup'].indexOf(best.id) !== -1) { best = findTopic('admin_approval'); bestScore = Math.max(bestScore, 9); }
    }

    if (!best || bestScore < 3) {
      return { id: 'fallback', title: 'How can I help?', answer: FALLBACK, score: bestScore, confident: false, fallback: true };
    }
    var ans = best.answer;
    var pg = pageName(page);
    if (best.id === 'load_product' && pg === 'products.html') {
      ans = 'To load a product, tap + Add Product, fill in the Name, Price, Category, and Barcode, then tap Save. You can change the price, category, and inventory later by opening the product and using the plus and minus buttons, then tapping Save.';
    }
    return { id: best.id, title: best.title, answer: ans, score: bestScore, confident: bestScore >= CONFIDENT_SCORE, fallback: false };
  }

  /* ------------------------------------------------------------------ *
   * Page-specific quick-tap chips
   * ------------------------------------------------------------------ */
  var CHIPS = {
    quicklaunch: ['How do I sign up?', 'Can I be both a producer and location?', 'What legal documents do I need?', 'When do I go live?'],
    producer: ['How do I load a product?', 'How do I add inventory?', 'How do I build a market special?', 'How do I set up preorders?'],
    location: ['How do I run checkout?', 'How do I build a market special?', 'How does cash pickup work?', 'How is sales tax calculated?'],
    admin: ['How do I approve a new signup?', 'How does month-end cash billing work?', 'How does the 0.25% admin fee work?', 'How do I share Quick Launch links?'],
    general: ['How do I set up preorders?', 'How do I make a marketing flyer?', 'How do I load a product?', 'How do payouts work?']
  };

  function chipGroup(page) {
    var p = pageName(page);
    if (p === 'quick-launch.html') return 'quicklaunch';
    if (p === 'producer.html' || p === 'products.html') return 'producer';
    if (p === 'location-admin.html' || p === 'location-checkout.html' || p === 'location-promotions.html') return 'location';
    if (p === 'admin.html') return 'admin';
    return 'general';
  }

  function getChips(page) { return CHIPS[chipGroup(page)].slice(); }

  /* ------------------------------------------------------------------ *
   * Spoken-text cleaner: strip markdown, emoji and symbols so answers sound natural
   * ------------------------------------------------------------------ */
  function cleanSpokenText(text) {
    var s = String(text == null ? '' : text);
    s = s.replace(/&amp;/g, ' and ').replace(/&mdash;|&ndash;/g, ', ').replace(/&nbsp;/g, ' ').replace(/&times;/g, ' ').replace(/&#\d+;/g, ' ');
    s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
    s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
    s = s.replace(/https?:\/\/\S+/g, ' ');
    s = s.replace(/\x60\x60\x60[\s\S]*?\x60\x60\x60/g, ' ');
    s = s.replace(/^[\s]*#{1,6}\s+/gm, '');
    s = s.replace(/^[\s]*[-*+\u2022]\s+/gm, '');
    s = s.replace(/(\*\*|__|\*|~~|\x60)/g, '');
    s = s.replace(/(\d)\s*%/g, '$1 percent');
    s = s.replace(/%/g, ' percent');
    s = s.replace(/(\d)\s*\u00d7\s*(\d)/g, '$1 by $2');
    s = s.replace(/\s*&\s*/g, ' and ');
    s = s.replace(/\s*\+\s*/g, ' plus ');
    s = s.replace(/\s*[\u2014\u2013]\s*/g, ', ');
    s = s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{2190}-\u{21FF}\u{2300}-\u{23FF}]/gu, ' ');
    s = s.replace(/[<>{}|\\^~\[\]#*=_]/g, ' ');
    s = s.replace(/[\u201c\u201d"]/g, '');
    s = s.replace(/\s+([,.!?;:])/g, '$1');
    s = s.replace(/,(\s*,)+/g, ',');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
  }

  /* ------------------------------------------------------------------ *
   * Optional live AI (only when local match is not confident)
   * ------------------------------------------------------------------ */
  function askAI(question, page, fetchImpl) {
    var f = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
    if (!f) return Promise.resolve(null);
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
    return f(AI_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: String(question).slice(0, 500), page: pageName(page) })
    }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (timer) clearTimeout(timer);
        if (d && d.ok && typeof d.answer === 'string' && d.answer.trim()) return d.answer.trim();
        return null;
      })
      .catch(function () { if (timer) clearTimeout(timer); return null; });
  }

  /* ------------------------------------------------------------------ *
   * UI
   * ------------------------------------------------------------------ */
  var CSS = [
    '#ffm-vh-btn{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:900;display:inline-flex;align-items:center;gap:7px;background:#1B4D3E;color:#fff;border:2px solid #F7F6F2;border-radius:999px;padding:11px 16px;font:700 .92rem -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;box-shadow:0 4px 14px rgba(15,40,30,.28);cursor:pointer;line-height:1}',
    '#ffm-vh-btn:hover{background:#143A2E}',
    '#ffm-vh-btn:focus-visible{outline:3px solid #C9A227;outline-offset:2px}',
    '#ffm-vh-btn .ffm-vh-ico{font-size:1.1rem}',
    'body.ffm-vh-checkout #ffm-vh-btn{right:auto;left:14px;bottom:calc(14px + env(safe-area-inset-bottom,0px));padding:9px 13px;font-size:.84rem}',
    '@media (max-width:699px){body.ffm-vh-checkout #ffm-vh-btn{bottom:calc(86px + env(safe-area-inset-bottom,0px));left:10px;padding:7px 11px;font-size:.8rem}}',
    '#ffm-vh-backdrop{position:fixed;inset:0;z-index:899;background:rgba(15,40,30,.28);display:none}',
    '#ffm-vh-backdrop.open{display:block}',
    '#ffm-vh-panel{position:fixed;right:12px;bottom:calc(70px + env(safe-area-inset-bottom,0px));z-index:901;width:min(380px,calc(100vw - 24px));max-height:calc(100vh - 150px);max-height:calc(100dvh - 96px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));display:none;flex-direction:column;background:#F7F6F2;color:#1F2933;border:1px solid #E0DCD3;border-radius:16px;box-shadow:0 12px 36px rgba(15,40,30,.3);overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}',
    '#ffm-vh-panel.open{display:flex}',
    'body.ffm-vh-checkout #ffm-vh-panel{right:auto;left:14px;bottom:calc(66px + env(safe-area-inset-bottom,0px))}',
    '@media (max-width:699px){body.ffm-vh-checkout #ffm-vh-panel{bottom:calc(126px + env(safe-area-inset-bottom,0px));left:10px;max-height:calc(100dvh - 200px)}}',
    '.ffm-vh-head{flex-shrink:0;background:#1B4D3E;color:#fff;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:8px}',
    '.ffm-vh-head strong{font-size:1rem}',
    '.ffm-vh-head small{display:block;font-weight:400;opacity:.85;font-size:.76rem;margin-top:2px}',
    '.ffm-vh-x{flex-shrink:0;background:rgba(255,255,255,.22);border:none;color:#fff;width:36px;height:36px;border-radius:50%;font-size:1.35rem;cursor:pointer;line-height:1;display:inline-flex;align-items:center;justify-content:center}',
    '.ffm-vh-body{flex:1 1 auto;min-height:0;padding:14px;overflow-y:auto;-webkit-overflow-scrolling:touch}',
    '.ffm-vh-micwrap{text-align:center;margin:2px 0 10px}',
    '#ffm-vh-mic{width:72px;height:72px;border-radius:50%;border:none;background:#1B4D3E;color:#fff;font-size:2rem;cursor:pointer;box-shadow:0 0 0 6px rgba(27,77,62,.15);transition:box-shadow .2s}',
    '#ffm-vh-mic.listening{background:#B3261E;animation:ffmVhPulse 1.2s infinite}',
    '@keyframes ffmVhPulse{0%{box-shadow:0 0 0 6px rgba(179,38,30,.35)}50%{box-shadow:0 0 0 16px rgba(45,106,79,.18)}100%{box-shadow:0 0 0 6px rgba(179,38,30,.35)}}',
    '.ffm-vh-miclabel{display:block;margin-top:8px;font-weight:700;color:#1B4D3E;font-size:.92rem}',
    '.ffm-vh-status{min-height:1.2em;margin-top:4px;font-size:.84rem;color:#52606D}',
    '.ffm-vh-status.live{color:#1B4D3E;font-style:italic}',
    '.ffm-vh-note{background:#FFF6DC;border-left:4px solid #C9A227;padding:8px 10px;border-radius:8px;font-size:.82rem;line-height:1.4;margin:0 0 10px;color:#4a3d10}',
    '.ffm-vh-form{display:flex;gap:6px;margin:6px 0 10px}',
    '#ffm-vh-input{flex:1;min-width:0;padding:11px 12px;border:1.5px solid #D9E2EC;border-radius:9px;font-size:16px;background:#fff;color:#1F2933}',
    '#ffm-vh-input:focus{outline:none;border-color:#1B4D3E;box-shadow:0 0 0 3px rgba(27,77,62,.18)}',
    '#ffm-vh-input.highlight{border-color:#C9A227;box-shadow:0 0 0 3px rgba(201,162,39,.3)}',
    '#ffm-vh-ask{background:#1B4D3E;color:#fff;border:none;border-radius:9px;padding:0 16px;font-weight:700;cursor:pointer;font-size:.92rem}',
    '.ffm-vh-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}',
    '.ffm-vh-chip{background:#E8F2EE;color:#1B4D3E;border:1px solid #C9DDD4;border-radius:999px;padding:7px 11px;font-size:.8rem;font-weight:600;cursor:pointer;text-align:left}',
    '.ffm-vh-chip:hover{background:#D8E9E1}',
    '.ffm-vh-answer{display:none;background:#fff;border:1px solid #E6E2DA;border-radius:12px;padding:12px;margin-top:4px}',
    '.ffm-vh-answer.show{display:block}',
    '.ffm-vh-q{font-size:.8rem;color:#52606D;margin-bottom:6px}',
    '.ffm-vh-title{font-weight:700;color:#1B4D3E;font-size:.95rem;margin-bottom:4px}',
    '.ffm-vh-text{font-size:.92rem;line-height:1.5}',
    '.ffm-vh-controls{flex-shrink:0;display:none;flex-wrap:wrap;gap:6px;padding:10px 14px;border-top:1px solid #E0DCD3;background:#F7F6F2}',
    '.ffm-vh-controls.show{display:flex}',
    '.ffm-vh-controls button{background:#fff;color:#1B4D3E;border:1.5px solid #1B4D3E;border-radius:8px;padding:6px 10px;font-size:.78rem;font-weight:700;cursor:pointer}',
    '.ffm-vh-controls button[aria-pressed="false"]{background:#F1EFEA;color:#6b7280;border-color:#C9C1B4}',
    '@media (prefers-reduced-motion:reduce){#ffm-vh-mic.listening{animation:none}}'
  ].join('\n');

  var state = { mounted: false, open: false, listening: false, recognition: null, voiceOn: true, lastSpoken: '', page: '' };

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }

  function getRecognitionCtor() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function pickVoice() {
    try {
      var voices = window.speechSynthesis.getVoices() || [];
      var en = voices.filter(function (v) { return /^en(-|_)?US/i.test(v.lang); });
      if (!en.length) en = voices.filter(function (v) { return /^en/i.test(v.lang); });
      var pref = ['natural', 'google us english', 'samantha', 'ava', 'allison', 'jenny', 'aria', 'karen'];
      for (var i = 0; i < pref.length; i++) {
        for (var j = 0; j < en.length; j++) if (en[j].name.toLowerCase().indexOf(pref[i]) !== -1) return en[j];
      }
      return en[0] || null;
    } catch (e) { return null; }
  }

  function stopSpeaking() {
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
  }

  function speak(text, force) {
    state.lastSpoken = text;
    if ((!state.voiceOn && !force) || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(cleanSpokenText(text));
      u.lang = 'en-US';
      u.rate = 1.0;
      u.pitch = 1.0;
      var v = pickVoice();
      if (v) u.voice = v;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }

  function setStatus(text, live) {
    var s = document.getElementById('ffm-vh-status');
    if (!s) return;
    s.textContent = text || '';
    s.className = 'ffm-vh-status' + (live ? ' live' : '');
  }

  function showAnswer(question, title, text) {
    var box = document.getElementById('ffm-vh-answer');
    if (!box) return;
    document.getElementById('ffm-vh-q').textContent = question ? 'You asked: \u201c' + question + '\u201d' : '';
    document.getElementById('ffm-vh-title').textContent = title || '';
    document.getElementById('ffm-vh-text').textContent = text;
    box.classList.add('show');
    var c = document.getElementById('ffm-vh-controls');
    if (c) c.classList.add('show');
    speak(text);
    // Keep the microphone, input and chips in view; only scroll if the answer starts below the fold.
    try {
      var bd = box.parentNode;
      var top = box.getBoundingClientRect().top - bd.getBoundingClientRect().top + bd.scrollTop;
      if (top > bd.scrollTop + bd.clientHeight - 80) bd.scrollTop = Math.max(0, top - 8);
    } catch (e) {}
  }

  function handleQuestion(q) {
    q = String(q || '').trim();
    if (!q) { setStatus('Please say or type a question.'); return; }
    stopListening();
    setStatus('');
    var res = answer(q, state.page);
    if (res.confident || res.id === 'help') {
      showAnswer(q, res.fallback ? 'How can I help?' : res.title, res.answer);
      return;
    }
    // Low local confidence: try the optional live AI helper, then fall back locally.
    setStatus('Looking that up\u2026');
    askAI(q, state.page).then(function (ai) {
      setStatus('');
      if (ai) showAnswer(q, 'Answer', ai);
      else showAnswer(q, res.fallback ? 'How can I help?' : res.title, res.answer);
    });
  }

  function stopListening() {
    if (state.recognition && state.listening) { try { state.recognition.stop(); } catch (e) {} }
    state.listening = false;
    var mic = document.getElementById('ffm-vh-mic');
    if (mic) mic.classList.remove('listening');
  }

  function startListening() {
    var Ctor = getRecognitionCtor();
    var input = document.getElementById('ffm-vh-input');
    if (!Ctor) {
      setStatus('Voice input is not supported in this browser. Type your question below and I\'ll answer out loud.');
      if (input) { input.classList.add('highlight'); try { input.focus(); } catch (e) {} }
      return;
    }
    if (state.listening) { stopListening(); return; }
    stopSpeaking();
    var rec;
    try { rec = new Ctor(); } catch (e) { setStatus('Could not start the microphone. Type your question below.'); return; }
    state.recognition = rec;
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    var finalText = '';
    rec.onstart = function () {
      state.listening = true;
      var mic = document.getElementById('ffm-vh-mic');
      if (mic) mic.classList.add('listening');
      setStatus('Listening\u2026 ask your question.', true);
    };
    rec.onresult = function (ev) {
      var interim = '';
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var t = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) finalText += t; else interim += t;
      }
      var shown = (finalText + ' ' + interim).trim();
      if (input && shown) input.value = shown;
      if (shown) setStatus('\u201c' + shown + '\u201d', true);
    };
    rec.onerror = function (ev) {
      var err = ev && ev.error;
      if (err === 'not-allowed' || err === 'service-not-allowed') setStatus('Microphone access was blocked. Type your question below.');
      else if (err === 'no-speech') setStatus('I didn\'t hear anything. Tap the microphone and try again, or type your question.');
      else if (err !== 'aborted') setStatus('Voice input had a problem. Type your question below.');
      if (input) input.classList.add('highlight');
    };
    rec.onend = function () {
      state.listening = false;
      var mic = document.getElementById('ffm-vh-mic');
      if (mic) mic.classList.remove('listening');
      var q = (finalText || '').trim();
      if (q) handleQuestion(q);
      else if (/Listening/.test((document.getElementById('ffm-vh-status') || {}).textContent || '')) setStatus('Tap the microphone and ask your question, or type it below.');
    };
    try { rec.start(); } catch (e) { setStatus('Could not start the microphone. Type your question below.'); }
  }

  function updateBtnLabel(isOpen) {
    var ico = document.getElementById('ffm-vh-btn-ico');
    var lbl = document.getElementById('ffm-vh-btn-lbl');
    if (ico) ico.textContent = isOpen ? '\u2715' : '\ud83c\udf99\ufe0f';
    if (lbl) lbl.textContent = isOpen ? 'Close Helper' : 'Ask a Question';
  }

  function openPanel() {
    var p = document.getElementById('ffm-vh-panel');
    if (!p) return;
    var bd = document.getElementById('ffm-vh-backdrop');
    if (bd) bd.classList.add('open');
    p.classList.add('open');
    p.setAttribute('aria-hidden', 'false');
    state.open = true;
    updateBtnLabel(true);
    var btn = document.getElementById('ffm-vh-btn');
    if (btn) btn.setAttribute('aria-expanded', 'true');
  }

  function closePanel() {
    var p = document.getElementById('ffm-vh-panel');
    if (!p) return;
    stopListening();
    stopSpeaking();
    var bd = document.getElementById('ffm-vh-backdrop');
    if (bd) bd.classList.remove('open');
    p.classList.remove('open');
    p.setAttribute('aria-hidden', 'true');
    state.open = false;
    updateBtnLabel(false);
    var btn = document.getElementById('ffm-vh-btn');
    if (btn) { btn.setAttribute('aria-expanded', 'false'); try { btn.focus(); } catch (e) {} }
  }

  function mount(opts) {
    if (state.mounted || typeof document === 'undefined' || !document.body) return api;
    state.mounted = true;
    state.page = (opts && opts.page) || location.pathname;
    var pg = pageName(state.page);
    if (pg === 'location-checkout.html') document.body.classList.add('ffm-vh-checkout');

    try { state.voiceOn = localStorage.getItem('ffm_voice_help_voice') !== 'off'; } catch (e) { state.voiceOn = true; }

    var style = el('style', { id: 'ffm-vh-style' });
    style.textContent = CSS;
    document.head.appendChild(style);

    var backdrop = el('div', { id: 'ffm-vh-backdrop', 'aria-hidden': 'true' });
    backdrop.addEventListener('click', closePanel);
    document.body.appendChild(backdrop);

    var btn = el('button', { id: 'ffm-vh-btn', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': 'ffm-vh-panel', title: 'Ask a question out loud' });
    btn.appendChild(el('span', { id: 'ffm-vh-btn-ico', class: 'ffm-vh-ico', 'aria-hidden': 'true' }, '\ud83c\udf99\ufe0f'));
    btn.appendChild(el('span', { id: 'ffm-vh-btn-lbl' }, 'Ask a Question'));
    btn.addEventListener('click', function () { state.open ? closePanel() : openPanel(); });
    document.body.appendChild(btn);

    var panel = el('div', { id: 'ffm-vh-panel', role: 'dialog', 'aria-label': 'Voice Setup & Program Helper', 'aria-hidden': 'true' });
    var head = el('div', { class: 'ffm-vh-head' });
    var ht = el('div');
    ht.appendChild(el('strong', null, 'Voice Setup & Program Helper'));
    ht.appendChild(el('small', null, 'Farm Fresh Montana \u00b7 ask out loud or type'));
    head.appendChild(ht);
    var x = el('button', { class: 'ffm-vh-x', type: 'button', 'aria-label': 'Close helper' }, '\u00d7');
    x.addEventListener('click', closePanel);
    head.appendChild(x);
    panel.appendChild(head);

    var body = el('div', { class: 'ffm-vh-body' });
    var supported = !!getRecognitionCtor();
    if (!supported) {
      body.appendChild(el('p', { class: 'ffm-vh-note', id: 'ffm-vh-nospeech' }, 'Voice input isn\'t supported in this browser, but you can type your question below and I\'ll still answer out loud. For spoken questions, try Chrome, Edge, or Safari.'));
    }
    var mw = el('div', { class: 'ffm-vh-micwrap' });
    var mic = el('button', { id: 'ffm-vh-mic', type: 'button', 'aria-label': 'Tap and ask out loud' }, '\ud83c\udf99\ufe0f');
    mic.addEventListener('click', startListening);
    mw.appendChild(mic);
    mw.appendChild(el('span', { class: 'ffm-vh-miclabel' }, supported ? 'Tap & Ask Out Loud' : 'Type Your Question Below'));
    mw.appendChild(el('div', { id: 'ffm-vh-status', class: 'ffm-vh-status', role: 'status', 'aria-live': 'polite' }));
    body.appendChild(mw);

    var form = el('form', { class: 'ffm-vh-form' });
    var input = el('input', { id: 'ffm-vh-input', type: 'text', placeholder: 'Or type your question\u2026', autocomplete: 'off', 'aria-label': 'Type your question' });
    if (!supported) input.classList.add('highlight');
    var ask = el('button', { id: 'ffm-vh-ask', type: 'submit' }, 'Ask');
    form.appendChild(input);
    form.appendChild(ask);
    form.addEventListener('submit', function (ev) { ev.preventDefault(); handleQuestion(input.value); });
    body.appendChild(form);

    body.appendChild(el('div', { style: 'font-size:.78rem;color:#52606D;margin-bottom:6px;font-weight:600' }, 'Try asking:'));
    var chips = el('div', { class: 'ffm-vh-chips', id: 'ffm-vh-chips' });
    getChips(state.page).forEach(function (c) {
      var b = el('button', { type: 'button', class: 'ffm-vh-chip' }, c);
      b.addEventListener('click', function () { input.value = c; handleQuestion(c); });
      chips.appendChild(b);
    });
    body.appendChild(chips);

    var ans = el('div', { class: 'ffm-vh-answer', id: 'ffm-vh-answer', 'aria-live': 'polite' });
    ans.appendChild(el('div', { class: 'ffm-vh-q', id: 'ffm-vh-q' }));
    ans.appendChild(el('div', { class: 'ffm-vh-title', id: 'ffm-vh-title' }));
    ans.appendChild(el('div', { class: 'ffm-vh-text', id: 'ffm-vh-text' }));
    var ctl = el('div', { class: 'ffm-vh-controls' });
    var replay = el('button', { type: 'button', id: 'ffm-vh-replay' }, '\ud83d\udd01 Replay');
    replay.addEventListener('click', function () { if (state.lastSpoken) speak(state.lastSpoken, true); });
    var stop = el('button', { type: 'button', id: 'ffm-vh-stop' }, '\u23f9 Stop Speaking');
    stop.addEventListener('click', stopSpeaking);
    var toggle = el('button', { type: 'button', id: 'ffm-vh-voice', 'aria-pressed': state.voiceOn ? 'true' : 'false' }, state.voiceOn ? '\ud83d\udd0a Voice On' : '\ud83d\udd07 Voice Off');
    toggle.addEventListener('click', function () {
      state.voiceOn = !state.voiceOn;
      toggle.setAttribute('aria-pressed', state.voiceOn ? 'true' : 'false');
      toggle.textContent = state.voiceOn ? '\ud83d\udd0a Voice On' : '\ud83d\udd07 Voice Off';
      if (!state.voiceOn) stopSpeaking();
      try { localStorage.setItem('ffm_voice_help_voice', state.voiceOn ? 'on' : 'off'); } catch (e) {}
    });
    ctl.appendChild(replay); ctl.appendChild(stop); ctl.appendChild(toggle);
    body.appendChild(ans);
    panel.appendChild(body);
    ctl.className = 'ffm-vh-controls';
    ctl.id = 'ffm-vh-controls';
    panel.appendChild(ctl);
    document.body.appendChild(panel);

    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && state.open) closePanel(); });
    return api;
  }

  var api = {
    version: 'ffm-v121',
    TOPICS: TOPICS,
    FALLBACK: FALLBACK,
    normalize: normalize,
    answer: answer,
    getChips: getChips,
    chipGroup: chipGroup,
    cleanSpokenText: cleanSpokenText,
    askAI: askAI,
    mount: mount,
    open: openPanel,
    close: closePanel,
    ask: handleQuestion,
    speak: speak,
    pageName: pageName
  };
  return api;
});
