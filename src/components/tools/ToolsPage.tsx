import { createElement, useEffect, useState } from 'react'
const path = '/nga-tools/tools.js'
export function ToolsPage() {
  const [error, setError] = useState(false)
  useEffect(() => {
    if (customElements.get('nga-tools')) return
    const existing = document.querySelector<HTMLScriptElement>('script[src="' + path + '"]')
    const script = existing || document.createElement('script')
    const fail = () => {
      script.remove()
      setError(true)
    }
    script.addEventListener('error', fail)
    if (!existing) {
      script.src = path
      script.async = true
      document.head.appendChild(script)
    }
    return () => script.removeEventListener('error', fail)
  }, [])
  if (error)
    return (
      <p role="alert">
        Tools could not load. <button onClick={() => location.reload()}>Try again</button>
      </p>
    )
  return createElement(
    'nga-tools',
    null,
    <>
      <noscript>
        <section>
          <h1>20 free tools for business, design and marketing</h1>
          <p>
            NearGrow Ads offers photo and video editing, business cards, posters, QR codes,
            invoices, sales tools, and business and marketing calculators.
          </p>
          <p>Categories: Design &amp; media, QR &amp; sharing, Calculators, Business, and Marketing.</p>
          <ul>
            <li>Photo Studio</li>
            <li>Video Editor</li>
            <li>Business Card Studio</li>
            <li>Offer Poster</li>
            <li>Invoice &amp; Quote</li>
            <li>GST Calculator</li>
            <li>WhatsApp QR</li>
            <li>Review QR Maker</li>
            <li>Image Resizer</li>
            <li>Video to GIF</li>
            <li>Profit Calculator</li>
            <li>Discount &amp; Margin</li>
            <li>Ad Budget Planner</li>
            <li>Campaign Metrics</li>
            <li>Reminders</li>
            <li>Margin &amp; Markup</li>
            <li>Sales Incentives</li>
            <li>Daily Sales Report</li>
            <li>TDS Calculator</li>
            <li>Marketplace Profit</li>
          </ul>
        </section>
      </noscript>
      <p role="status">Opening tools…</p>
    </>,
  )
}
