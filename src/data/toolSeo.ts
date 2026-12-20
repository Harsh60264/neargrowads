import { catalog } from '../components/home-discovery/catalog';

export interface ToolSeoPage {
  id: string;
  slug: string;
  name: string;
  title: string;
  description: string;
  h1: string;
  introduction: string;
  useCase: string;
  instructions: readonly [string, string, string];
  features: readonly string[];
  example: string;
  faq: readonly { question: string; answer: string }[];
  related: readonly string[];
}

export const TOOL_SEO_PAGES = [
  {
    id: 'photo-studio',
    slug: 'photo-editor',
    name: 'Photo Studio',
    title: 'Free Online Photo Editor | Filters, Stickers & Text | NearGrow Ads',
    description: 'Edit a photo online with filters, frames, stickers and text in NearGrow Ads Photo Studio. Import an image, customize it and download your result.',
    h1: 'Edit photos online with Photo Studio',
    introduction: 'Photo Studio is a browser-based photo editor for quick creative work. Import an image, adjust its look with filters and frames, add stickers or text, then export the finished image.',
    useCase: 'Create a polished product image, prepare a social post, or add a short label to a campaign photo without leaving your browser.',
    instructions: ['Open Photo Studio and import a photo from your device.', 'Choose a filter or frame, then add and arrange stickers or text.', 'Review the canvas and use the editor download control to save your image.'],
    features: ['Photo import and canvas editing', 'Filters and frames', 'Stickers and editable text', 'Image export from the editor'],
    example: 'For a product announcement, import the product photo, apply a subtle filter, add a short offer label and export the edited image for your next post.',
    faq: [
      { question: 'Can I add text and stickers to a photo?', answer: 'Yes. Photo Studio includes text and sticker controls alongside filters and frames.' },
      { question: 'Do I need to upload my photo to an account?', answer: 'No account is required to open the editor. Choose an image from your device to begin.' },
    ],
    related: ['image-resizer', 'poster', 'video-editor'],
  },
  {
    id: 'video-editor',
    slug: 'video-editor',
    name: 'Video Editor',
    title: 'Free Online Video Editor | Clips, Music & Transitions | NearGrow Ads',
    description: 'Trim and arrange video clips, add music and transitions, then export a finished edit with the NearGrow Ads online Video Editor.',
    h1: 'Edit videos online with the Video Editor',
    introduction: 'The Video Editor brings clip trimming, timeline arrangement, music and transitions into one browser-based workspace. Import your footage and build an edit on the timeline.',
    useCase: 'Prepare a short product reel, combine several clips for a campaign, or add music and transitions to a social video.',
    instructions: ['Open the editor and import one or more video clips.', 'Arrange and trim clips on the timeline; add music or transitions where needed.', 'Preview the edit and use the export controls to download the video.'],
    features: ['Video import and timeline editing', 'Clip trimming and arrangement', 'Music and transition controls', 'Preview and video export'],
    example: 'For a short campaign reel, add two product clips, trim each to the useful moments, place a transition between them and add a music loop before export.',
    faq: [
      { question: 'Can I add more than one clip?', answer: 'Yes. The timeline supports adding and arranging multiple clips in an edit.' },
      { question: 'Can I add music and transitions?', answer: 'Yes. Music and transition controls are part of the Video Editor workflow.' },
    ],
    related: ['gif', 'photo-studio', 'campaign-metrics'],
  },
  {
    id: 'business-card',
    slug: 'business-card',
    name: 'Business Card Studio',
    title: 'Free Business Card Maker Online | NearGrow Ads',
    description: 'Design both sides of a business card with templates, a logo, stickers and a contact QR code in NearGrow Ads Business Card Studio.',
    h1: 'Design a business card online',
    introduction: 'Business Card Studio helps you prepare a two-sided card design. Start from a template, add your brand details and logo, and include a contact QR code when useful.',
    useCase: 'Create a printable business card concept for a local service, shop or professional profile.',
    instructions: ['Choose a business card template and open its editable canvas.', 'Add your business details, logo, stickers or contact QR code.', 'Review both sides and download the completed design.'],
    features: ['Business card templates', 'Front-and-back design controls', 'Logo and sticker placement', 'Contact QR code option'],
    example: 'A consultant can place their name and contact details on the front, then use the reverse side for a short service list and a QR code that opens their contact information.',
    faq: [
      { question: 'Can I design both sides of the card?', answer: 'Yes. Business Card Studio supports front and back card layouts.' },
      { question: 'Can I add a logo or QR code?', answer: 'Yes. The editor supports logo and sticker placement plus a contact QR feature.' },
    ],
    related: ['poster', 'invoice', 'whatsapp'],
  },
  {
    id: 'poster',
    slug: 'offer-poster',
    name: 'Offer Poster',
    title: 'Free Offer Poster Maker Online | NearGrow Ads',
    description: 'Make an offer poster from photos, stickers and a QR code with NearGrow Ads. Choose a design, customize its canvas and download the result.',
    h1: 'Create an offer poster online',
    introduction: 'Offer Poster is a browser-based design canvas for promotional artwork. Combine a photo, stickers and a QR code to prepare a clear offer graphic.',
    useCase: 'Make a promotion for a shop, service business or local campaign and give customers a scannable way to respond.',
    instructions: ['Open Offer Poster and choose a starting design.', 'Add your image, offer text, stickers and a QR code as needed.', 'Check the layout at the intended size and download the poster.'],
    features: ['Poster templates and editable canvas', 'Photo and sticker placement', 'QR code feature', 'Downloadable design'],
    example: 'A café can feature a dish photo, add a short weekday offer and include a QR code that opens its chosen link.',
    faq: [
      { question: 'Can I use my own photo?', answer: 'Yes. Import a photo into the poster canvas and arrange it with the other design elements.' },
      { question: 'Can the poster include a QR code?', answer: 'Yes. The poster editor includes a QR code feature.' },
    ],
    related: ['business-card', 'photo-studio', 'review-qr'],
  },
  {
    id: 'invoice',
    slug: 'invoice-quote',
    name: 'Invoice & Quote',
    title: 'Free Invoice and Quote Maker Online | NearGrow Ads',
    description: 'Create an invoice or quotation, enter customer and billing details, and save a PDF with the NearGrow Ads Invoice & Quote tool.',
    h1: 'Create an invoice or quote online',
    introduction: 'Invoice & Quote provides a simple way to prepare a customer-facing invoice or quotation and export it as a PDF.',
    useCase: 'Draft a quote for a project, prepare a sales invoice, or keep a downloadable billing document for a customer.',
    instructions: ['Choose an invoice or quotation and enter the business and customer details.', 'Add the relevant line items, amounts and tax details.', 'Review the totals and generate the PDF for download.'],
    features: ['Invoice and quotation documents', 'Customer and item details', 'Tax and amount fields', 'PDF generation and download'],
    example: 'A designer can list the agreed project work and price in a quotation, review the final total, then download the PDF to share with the customer.',
    faq: [
      { question: 'Can I export the document as a PDF?', answer: 'Yes. The tool provides PDF generation and download for invoices and quotes.' },
      { question: 'Does the tool send an invoice to my customer?', answer: 'No. It generates a document for you to download and share through your usual channel.' },
    ],
    related: ['gst', 'daily', 'business-card'],
  },
  {
    id: 'gst',
    slug: 'gst-calculator',
    name: 'GST Calculator',
    title: 'GST Calculator Online | Add or Remove GST | NearGrow Ads',
    description: 'Calculate an amount with or without GST and view the tax split for a selected rate using the NearGrow Ads GST Calculator.',
    h1: 'Calculate GST online',
    introduction: 'The GST Calculator works out tax-inclusive or tax-exclusive amounts and shows a split by tax type for the selected rate.',
    useCase: 'Check the tax component of a quoted price, or estimate a pre-tax amount from a GST-inclusive figure.',
    instructions: ['Enter the amount and choose whether GST should be added or removed.', 'Select the applicable GST rate in the calculator.', 'Review the calculated total and displayed tax split.'],
    features: ['Add GST to an entered amount', 'Remove GST from a tax-inclusive amount', 'Selectable tax rate', 'CGST, SGST and IGST split display'],
    example: 'At an assumed 18% rate, ₹10,000 before tax becomes ₹11,800 including GST. For an eligible intra-state split, the displayed CGST and SGST components are ₹900 each.',
    faq: [
      { question: 'Can I calculate a GST-inclusive price backwards?', answer: 'Yes. Choose the remove-GST calculation and enter the tax-inclusive amount and rate.' },
      { question: 'Is the result tax advice?', answer: 'No. Use the result as a calculation aid and confirm tax treatment and rate with a qualified tax professional.' },
    ],
    related: ['invoice', 'tds', 'margin'],
  },
  {
    id: 'whatsapp',
    slug: 'whatsapp-qr',
    name: 'WhatsApp QR',
    title: 'WhatsApp QR Code Generator | NearGrow Ads',
    description: 'Create a QR code that opens a WhatsApp chat with your chosen number and message using the NearGrow Ads WhatsApp QR tool.',
    h1: 'Create a WhatsApp QR code',
    introduction: 'WhatsApp QR creates a scannable entry point to a chat. Set the destination number and optional opening message, then download the QR code.',
    useCase: 'Place a chat QR on a business card, counter sign or offer poster so customers can start an enquiry from their phone.',
    instructions: ['Enter the WhatsApp number, including its country code.', 'Add an optional message that should appear in the chat.', 'Generate and download the QR code, then test it with a phone camera.'],
    features: ['WhatsApp chat destination', 'Optional prefilled message', 'QR code generation', 'Downloadable QR artwork'],
    example: 'A repair shop can create a code with a short opening message such as “I would like to ask about a repair” and print it on a counter card.',
    faq: [
      { question: 'Does scanning send a message automatically?', answer: 'No. The QR opens a WhatsApp chat with the chosen destination and optional draft message; the person scanning it decides whether to send.' },
      { question: 'Should I test the QR before printing?', answer: 'Yes. Scan the downloaded code on a phone and confirm that it opens the intended chat.' },
    ],
    related: ['review-qr', 'poster', 'business-card'],
  },
  {
    id: 'review-qr',
    slug: 'review-qr-maker',
    name: 'Review QR Maker',
    title: 'Google Review QR Code Maker | NearGrow Ads',
    description: 'Turn your Google Business review link into a scannable QR code with NearGrow Ads Review QR Maker, then download and test the code.',
    h1: 'Make a QR code for Google reviews',
    introduction: 'Review QR Maker converts a Google Business review URL into a QR code that customers can scan to reach the review page.',
    useCase: 'Add a direct review link to a receipt, table card or follow-up note to make the destination easy to open.',
    instructions: ['Copy the review URL for the correct Google Business Profile.', 'Paste it into Review QR Maker and generate the code.', 'Download the QR artwork and scan it to verify the destination before sharing.'],
    features: ['Google review URL input', 'QR code generation', 'Downloadable QR artwork', 'Preview and destination testing'],
    example: 'A store can print the generated code on a small counter card. Customers scan it and choose whether to leave a review on the linked Google page.',
    faq: [
      { question: 'Does the QR code create a review automatically?', answer: 'No. It opens the review destination; customers choose whether to write and submit their own review.' },
      { question: 'Can I use any URL?', answer: 'Use the review link for the Google Business Profile you want customers to visit, and test the generated QR before printing.' },
    ],
    related: ['whatsapp', 'poster', 'business-card'],
  },
  {
    id: 'image-resizer',
    slug: 'image-resizer',
    name: 'Image Resizer',
    title: 'Free Image Resizer and Compressor Online | NearGrow Ads',
    description: 'Resize, crop and compress a batch of photos for social media with NearGrow Ads Image Resizer, then download the prepared images.',
    h1: 'Resize and compress images online',
    introduction: 'Image Resizer prepares one or more photos by resizing, cropping and compressing them in the browser.',
    useCase: 'Prepare a group of campaign images for social channels or make large photos easier to share.',
    instructions: ['Import the images you want to prepare.', 'Choose the crop or output dimensions and adjust compression settings.', 'Review the results and download the resized images.'],
    features: ['Batch photo import', 'Resize and crop controls', 'Image compression', 'Download prepared images'],
    example: 'Before publishing a campaign, select a batch of product photos, crop them to a consistent composition and compress the results for faster sharing.',
    faq: [
      { question: 'Can I process more than one photo?', answer: 'Yes. Image Resizer supports batch photo imports.' },
      { question: 'Does resizing change the original files?', answer: 'The tool produces edited output files for download; keep your originals if you need them unchanged.' },
    ],
    related: ['photo-studio', 'poster', 'gif'],
  },
  {
    id: 'gif',
    slug: 'video-to-gif',
    name: 'Video to GIF',
    title: 'Free Video to GIF Converter Online | NearGrow Ads',
    description: 'Trim a video clip, choose a crop and export a looping GIF with the NearGrow Ads Video to GIF converter.',
    h1: 'Convert a video clip to GIF',
    introduction: 'Video to GIF turns a selected video segment into a looping animation. Set the trim range and crop to focus on the moment you want to share.',
    useCase: 'Make a short product demonstration or a repeating visual snippet for a message or social post.',
    instructions: ['Import a video and choose the segment to use.', 'Adjust the crop so the subject fits the intended frame.', 'Preview the loop and export the GIF.'],
    features: ['Video clip import', 'Trim range selection', 'Crop controls', 'Looping GIF export'],
    example: 'For a product demo, select a brief moment showing the product in use, crop away unrelated background and export the short loop.',
    faq: [
      { question: 'Can I select only part of a video?', answer: 'Yes. Choose a trim range before converting the selected clip.' },
      { question: 'Can I change what appears in the GIF frame?', answer: 'Yes. The converter includes crop controls for the output.' },
    ],
    related: ['video-editor', 'image-resizer', 'photo-studio'],
  },
  {
    id: 'profit',
    slug: 'profit-calculator',
    name: 'Profit Calculator',
    title: 'Profit Calculator for Discounts and Costs | NearGrow Ads',
    description: 'Estimate profit or loss after a discount using your price and cost inputs with the NearGrow Ads Profit Calculator.',
    h1: 'Calculate profit after a discount',
    introduction: 'Profit Calculator compares price and cost inputs to show the result after a discount. Use it to check the effect of a sale price before publishing an offer.',
    useCase: 'Estimate whether a proposed promotion leaves a positive margin on a product or service.',
    instructions: ['Enter the selling price and cost details requested by the calculator.', 'Set the discount or sale price to evaluate.', 'Review the resulting profit or loss and share the calculation if needed.'],
    features: ['Price and cost inputs', 'Discount scenario calculation', 'Profit or loss result', 'Shareable result'],
    example: 'If an item costs ₹600 and sells for ₹1,000, the pre-discount gross difference is ₹400. Enter a proposed discount to see how the sale changes that result.',
    faq: [
      { question: 'Does the result include every business expense?', answer: 'The calculation reflects the inputs supported by the tool. Add any relevant costs you track separately before making a pricing decision.' },
      { question: 'Can I share the calculation?', answer: 'The tool includes a share action for the displayed result.' },
    ],
    related: ['discount-margin', 'margin', 'market'],
  },
  {
    id: 'discount-margin',
    slug: 'discount-margin',
    name: 'Discount & Margin',
    title: 'Discount and Margin Calculator | NearGrow Ads',
    description: 'Compare selling price and margin before and after a sale with the NearGrow Ads Discount & Margin calculator.',
    h1: 'Compare discount and profit margin',
    introduction: 'Discount & Margin compares an original selling price with a discounted price and shows how the change affects the margin using your cost inputs.',
    useCase: 'Check a planned sale price before advertising a discount, especially when you need to keep a target margin in view.',
    instructions: ['Enter the original price and cost used by the calculator.', 'Set the discount or sale price you want to compare.', 'Review the before-and-after price and margin results.'],
    features: ['Original and discounted price comparison', 'Cost-based margin calculation', 'Before-and-after results', 'Shareable calculation output'],
    example: 'With a ₹1,000 list price and ₹600 cost, a 10% discount gives a ₹900 sale price and a ₹300 gross difference before other costs.',
    faq: [
      { question: 'Is margin the same as markup?', answer: 'No. Margin is profit as a share of selling price; markup is profit as a share of cost.' },
      { question: 'Can I compare a custom sale price?', answer: 'Yes. Enter the sale price or discount in the calculator and compare the resulting margin.' },
    ],
    related: ['profit', 'margin', 'ad-budget'],
  },
  {
    id: 'ad-budget',
    slug: 'ad-budget-planner',
    name: 'Ad Budget Planner',
    title: 'Ad Budget Planner and Lead Forecast | NearGrow Ads',
    description: 'Estimate advertising spend and potential lead volume from your budget and cost assumptions with the NearGrow Ads Ad Budget Planner.',
    h1: 'Plan an advertising budget',
    introduction: 'Ad Budget Planner helps translate a campaign budget and cost-per-lead assumption into an estimated spend plan and lead volume.',
    useCase: 'Compare budget scenarios before setting a campaign cap or discussing lead targets with your team.',
    instructions: ['Enter the budget period and available spend.', 'Provide the cost or lead assumptions requested by the planner.', 'Compare the estimated spend and lead volume across the displayed scenario.'],
    features: ['Campaign spend planning', 'Daily budget estimates', 'Lead-volume forecast from entered assumptions', 'Scenario comparison'],
    example: 'At an assumed ₹150 per lead, a ₹300 daily budget corresponds to roughly two leads per day as a simple planning estimate, not a guarantee.',
    faq: [
      { question: 'Are the estimated leads guaranteed?', answer: 'No. The estimate depends on your inputs and is not a campaign performance promise.' },
      { question: 'Can I use the planner for a daily budget?', answer: 'Yes. The planner supports daily spend planning and lead estimates.' },
    ],
    related: ['campaign-metrics', 'discount-margin', 'profit'],
  },
  {
    id: 'campaign-metrics',
    slug: 'campaign-metrics',
    name: 'Campaign Metrics',
    title: 'Campaign Metrics Calculator | CPL, CTR and ROAS | NearGrow Ads',
    description: 'Calculate CPL, CTR, ROAS and conversion rates from your campaign figures with the NearGrow Ads Campaign Metrics tool.',
    h1: 'Calculate advertising campaign metrics',
    introduction: 'Campaign Metrics turns campaign spend, impressions, clicks, leads and revenue inputs into common measures including CPL, CTR, ROAS and conversion rate.',
    useCase: 'Review a completed campaign or compare periods using the same definitions for clicks, leads, spend and revenue.',
    instructions: ['Enter the campaign spend, impressions, clicks, leads and revenue that you have.', 'Check that the inputs use the same reporting period.', 'Review the calculated CPL, CTR, ROAS and conversion rates.'],
    features: ['Cost per lead (CPL)', 'Click-through rate (CTR)', 'Return on ad spend (ROAS)', 'Conversion-rate calculations'],
    example: 'For ₹5,000 spend and 50 recorded leads, cost per lead is ₹100. Enter impressions and clicks as well to calculate CTR and related metrics.',
    faq: [
      { question: 'Which figures do I need?', answer: 'Enter the campaign figures requested on screen, such as spend, impressions, clicks, leads and revenue.' },
      { question: 'Does ROAS mean profit?', answer: 'No. ROAS compares attributed revenue with ad spend and does not subtract product or operating costs.' },
    ],
    related: ['ad-budget', 'profit', 'daily'],
  },
  {
    id: 'reminders',
    slug: 'reminders',
    name: 'Reminders',
    title: 'Business Reminder and Follow-up Planner | NearGrow Ads',
    description: 'Plan customer follow-ups, recurring tasks and due dates with NearGrow Ads Reminders, and track what is coming up.',
    h1: 'Plan business follow-ups and reminders',
    introduction: 'Reminders helps organize follow-ups and repeat tasks with due dates, notes and completion status so upcoming work is easier to review.',
    useCase: 'Keep track of a customer callback, a recurring stock check or an internal task that should be revisited on a chosen date.',
    instructions: ['Create a reminder with a clear title, due date and any helpful notes.', 'Set a repeat schedule when the task should recur.', 'Mark work complete when done and review the list for what is due next.'],
    features: ['Task titles and notes', 'Due date and time', 'Recurring reminders', 'Completion tracking and due notifications when supported by the browser'],
    example: 'Add a reminder to follow up with a customer on Friday, include the context in its notes and mark it complete after the call.',
    faq: [
      { question: 'Can I set a repeating reminder?', answer: 'Yes. Reminders supports repeat schedules for recurring tasks.' },
      { question: 'Will notifications appear automatically?', answer: 'The tool checks due reminders while it is open. Browser notifications may also be available when supported and permission has been granted.' },
    ],
    related: ['daily', 'invoice', 'incentives'],
  },
  {
    id: 'margin',
    slug: 'margin-markup',
    name: 'Margin & Markup',
    title: 'Margin and Markup Calculator | NearGrow Ads',
    description: 'Find a target selling price, net margin or wholesale cost with the NearGrow Ads Margin & Markup calculator.',
    h1: 'Calculate selling price, margin and markup',
    introduction: 'Margin & Markup works backwards from the pricing value you know to help estimate a target selling price, margin or wholesale cost.',
    useCase: 'Set a consistent price from unit cost, or compare the selling price implied by a chosen target margin.',
    instructions: ['Choose the value you want to calculate and enter the known price or cost inputs.', 'Enter the target margin or markup where requested.', 'Review the resulting price and compare it with your intended selling price.'],
    features: ['Target selling-price calculation', 'Margin and markup comparison', 'Wholesale-cost estimation', 'Reverse pricing inputs'],
    example: 'If your unit cost is ₹600 and you want to price for a 40% gross margin, the corresponding pre-tax selling price is ₹1,000 before other costs.',
    faq: [
      { question: 'What is the difference between margin and markup?', answer: 'Margin divides profit by selling price; markup divides profit by cost. The tool lets you work with the selected measure.' },
      { question: 'Does the calculated price include tax?', answer: 'Use the tax inputs shown in the tool if available; otherwise treat the result as a price calculation before applicable taxes.' },
    ],
    related: ['profit', 'discount-margin', 'gst'],
  },
  {
    id: 'incentives',
    slug: 'sales-incentives',
    name: 'Sales Incentives',
    title: 'Sales Commission and Incentive Calculator | NearGrow Ads',
    description: 'Work out commission slabs and bonus amounts for a sales team with the NearGrow Ads Sales Incentives calculator.',
    h1: 'Plan sales commissions and incentives',
    introduction: 'Sales Incentives helps calculate commission across the slabs and bonus rules you enter, making a sales incentive plan easier to review.',
    useCase: 'Estimate commission for a sales result or compare how a proposed slab structure affects payouts.',
    instructions: ['Enter the sales target or achieved amount and the relevant commission slabs.', 'Add any bonus values supported by the calculator.', 'Review the calculated incentive and payout breakdown.'],
    features: ['Commission slab inputs', 'Sales-target calculations', 'Bonus inputs', 'Payout result for review'],
    example: 'Enter the eligible sales amount and the plan’s rate slabs to compare the calculated commission with your proposed payout budget.',
    faq: [
      { question: 'Can I model more than one commission slab?', answer: 'Yes. The calculator is designed to work with commission slabs.' },
      { question: 'Does this set payroll or tax treatment?', answer: 'No. It calculates the incentive from your inputs; payroll and tax treatment should be checked separately.' },
    ],
    related: ['daily', 'profit', 'reminders'],
  },
  {
    id: 'daily',
    slug: 'daily-sales-report',
    name: 'Daily Sales Report',
    title: 'Daily Sales and Cash Reconciliation Report | NearGrow Ads',
    description: 'Reconcile cash, UPI, card receipts and expenses in a daily sales register, then export the report with NearGrow Ads.',
    h1: 'Prepare a daily sales report',
    introduction: 'Daily Sales Report organizes a day’s sales by payment type and records expenses so you can review the closing figures and export the register.',
    useCase: 'Close a shop or service desk by comparing cash, UPI and card collections with expenses for the day.',
    instructions: ['Enter sales totals by payment method and add the day’s expenses.', 'Review the calculated totals and reconciliation figures.', 'Export the register for your own records.'],
    features: ['Cash, UPI and card entries', 'Expense tracking', 'Daily totals and reconciliation', 'Report export'],
    example: 'At closing, enter cash, UPI and card totals plus recorded expenses, then compare the summary with your payment records before exporting.',
    faq: [
      { question: 'Can I export the daily register?', answer: 'Yes. The tool includes an export option for the register.' },
      { question: 'Does the report reconcile with my bank automatically?', answer: 'No. Enter and compare your figures with your own payment and cash records.' },
    ],
    related: ['invoice', 'gst', 'reminders'],
  },
  {
    id: 'tds',
    slug: 'tds-calculator',
    name: 'TDS Calculator',
    title: 'TDS and Late Interest Calculator | NearGrow Ads',
    description: 'Estimate TDS deductions, late interest or monthly salary TDS from the inputs supported by the NearGrow Ads TDS Calculator.',
    h1: 'Estimate TDS and related amounts',
    introduction: 'TDS Calculator provides estimates for supported deduction and interest scenarios, including monthly salary TDS inputs.',
    useCase: 'Make an initial estimate of a withholding amount or compare a salary-TDS scenario before checking the applicable rules.',
    instructions: ['Select the TDS calculation scenario shown in the tool.', 'Enter the amount, period and other requested details.', 'Review the estimate and verify applicable provisions with a tax professional.'],
    features: ['TDS deduction estimates', 'Late-interest estimates', 'Monthly salary TDS scenario', 'Inputs for supported sections'],
    example: 'Use the salary scenario with the figures requested by the calculator to review an estimate, then verify the result against current rules and the person’s actual tax details.',
    faq: [
      { question: 'Is this a substitute for tax advice?', answer: 'No. It provides estimates and does not account for every person’s circumstances or changes in tax law.' },
      { question: 'Can it estimate late interest?', answer: 'Yes. Late-interest estimation is among the supported TDS calculations.' },
    ],
    related: ['gst', 'invoice', 'daily'],
  },
  {
    id: 'market',
    slug: 'marketplace-profit',
    name: 'Marketplace Profit',
    title: 'Marketplace Seller Profit Calculator | NearGrow Ads',
    description: 'Compare marketplace fees, returns and payouts to estimate seller profit across supported marketplace scenarios.',
    h1: 'Compare marketplace fees and seller profit',
    introduction: 'Marketplace Profit compares seller-side costs, returns and payouts across supported marketplace inputs to help review a product’s expected proceeds.',
    useCase: 'Compare a listing’s estimated payout under different marketplace fee and return assumptions before setting a price.',
    instructions: ['Enter the selling price, cost and marketplace fee values requested by the calculator.', 'Add return or other payout adjustments supported by the form.', 'Compare the estimated payout and profit across the marketplace options.'],
    features: ['Marketplace fee inputs', 'Return and payout adjustments', 'Comparison across three marketplace scenarios', 'Estimated seller profit'],
    example: 'Enter the same product cost and selling price for each marketplace scenario, then compare the estimated fees and payout to see how the assumptions affect profit.',
    faq: [
      { question: 'Are marketplace fees automatically updated?', answer: 'Use the fee inputs shown in the tool and verify them against each marketplace’s current seller terms before making a decision.' },
      { question: 'Does the result guarantee a payout?', answer: 'No. It is an estimate based on the values entered; actual settlements can include additional charges or adjustments.' },
    ],
    related: ['profit', 'margin', 'daily'],
  },
] as const satisfies readonly ToolSeoPage[];

const pagesById = new Map<string, ToolSeoPage>(TOOL_SEO_PAGES.map((page) => [page.id, page]));
const pagesBySlug = new Map<string, ToolSeoPage>(TOOL_SEO_PAGES.map((page) => [page.slug, page]));

export function getToolSeoById(id: string): ToolSeoPage | undefined {
  return pagesById.get(id);
}

export function getToolSeoBySlug(slug: string): ToolSeoPage | undefined {
  return pagesBySlug.get(slug);
}

export function getToolPathById(id: string): string | undefined {
  const page = getToolSeoById(id);
  return page ? `/tools/${page.slug}` : undefined;
}

export function buildToolStructuredData(origin: string, canonicalUrl: string, page: ToolSeoPage) {
  const breadcrumbUrl = `${canonicalUrl}#breadcrumb`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: page.title,
        description: page.description,
        about: { '@type': 'Thing', name: page.name },
        breadcrumb: { '@id': breadcrumbUrl },
        isPartOf: { '@id': `${origin}/tools#webpage` },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': breadcrumbUrl,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: 'Tools', item: `${origin}/tools` },
          { '@type': 'ListItem', position: 3, name: page.name, item: canonicalUrl },
        ],
      },
    ],
  };
}

export function installedToolIds(): string[] {
  return catalog.tools.map(([id]) => id);
}
