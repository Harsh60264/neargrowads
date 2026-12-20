import { createElement, useEffect, useState } from 'react'
import { getToolPathById, getToolSeoBySlug, type ToolSeoPage } from '../../data/toolSeo'
import './toolSeoContent.css'

const path = '/nga-tools/tools.js'

function ToolSeoContent({ page }: { page: ToolSeoPage }) {
  const related = page.related
    .map((id) => getToolPathById(id))
    .filter((href): href is string => href !== undefined);
  return (
    <article className="ng-tool-seo">
      <nav aria-label="Breadcrumb">
        <ol>
          <li><a href="/">Home</a></li>
          <li><a href="/tools">Tools</a></li>
          <li aria-current="page">{page.name}</li>
        </ol>
      </nav>
      <header>
        <h1>{page.h1}</h1>
        <p>{page.introduction}</p>
        <p>{page.useCase}</p>
      </header>
      <section>
        <h2>How to use {page.name}</h2>
        {page.instructions.map((instruction, index) => (
          <section key={instruction}>
            <h3>Step {index + 1}</h3>
            <p>{instruction}</p>
          </section>
        ))}
      </section>
      <section>
        <h2>Features</h2>
        <ul>{page.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
        <h3>Example</h3>
        <p>{page.example}</p>
      </section>
      <section>
        <h2>Frequently asked questions</h2>
        {page.faq.map(({ question, answer }) => (
          <section key={question}>
            <h3>{question}</h3>
            <p>{answer}</p>
          </section>
        ))}
      </section>
      <nav aria-label="Related tools">
        <h2>Related tools</h2>
        <ul>
          {related.map((href) => {
            const relatedPage = getToolSeoBySlug(href.slice('/tools/'.length));
            if (!relatedPage) return null;
            return <li key={relatedPage.id}><a href={href}>{relatedPage.name}</a></li>;
          })}
        </ul>
      </nav>
    </article>
  );
}

export function ToolsPage({ toolSlug }: { toolSlug?: string }) {
  const [error, setError] = useState(false)
  const page = toolSlug ? getToolSeoBySlug(toolSlug) : undefined
  useEffect(() => {
    let active = true
    const alreadyDefined = Boolean(customElements.get('nga-tools'))
    if (page) {
      const currentUrl = new URL(window.location.href)
      const alreadyHasToolState = currentUrl.searchParams.has('tool')
      currentUrl.searchParams.set('tool', page.id)
      window.history[alreadyHasToolState ? 'replaceState' : 'pushState'](
        window.history.state,
        '',
        currentUrl,
      )
    }

    const existing = document.querySelector<HTMLScriptElement>('script[src="' + path + '"]')
    const script = existing || document.createElement('script')
    const fail = () => {
      script.remove()
      if (page) {
        const currentUrl = new URL(window.location.href)
        if (currentUrl.searchParams.get('tool') === page.id) {
          currentUrl.searchParams.delete('tool')
          window.history.replaceState(window.history.state, '', currentUrl)
        }
      }
      setError(true)
    }
    script.addEventListener('error', fail)
    if (!alreadyDefined && !existing) {
      script.src = path
      script.async = true
      document.head.appendChild(script)
    }

    if (page) {
      void customElements.whenDefined('nga-tools').then(() => new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      })).then(() => {
        if (!active) return
        if (alreadyDefined) window.dispatchEvent(new PopStateEvent('popstate'))
        const host = document.querySelector('nga-tools')
        let attempts = 0
        const removeQueryAfterOpen = () => {
          if (!active) return
          const dialog = host?.shadowRoot?.querySelector('[role="dialog"]')
          if (dialog) {
            const currentUrl = new URL(window.location.href)
            if (currentUrl.searchParams.get('tool') === page.id) {
              currentUrl.searchParams.delete('tool')
              window.history.replaceState(window.history.state, '', currentUrl)
            }
            return
          }
          if (attempts >= 120) {
            const currentUrl = new URL(window.location.href)
            if (currentUrl.searchParams.get('tool') === page.id) {
              currentUrl.searchParams.delete('tool')
              window.history.replaceState(window.history.state, '', currentUrl)
            }
            setError(true)
            return
          }
          attempts += 1
          requestAnimationFrame(removeQueryAfterOpen)
        }
        requestAnimationFrame(removeQueryAfterOpen)
      })
    }

    return () => {
      active = false
      script.removeEventListener('error', fail)
      if (page) {
        const currentUrl = new URL(window.location.href)
        if (currentUrl.searchParams.get('tool') === page.id) {
          currentUrl.searchParams.delete('tool')
          window.history.replaceState(window.history.state, '', currentUrl)
        }
      }
    }
  }, [page])
  if (error)
    return (
      <p role="alert">
        Tools could not load. <button onClick={() => location.reload()}>Try again</button>
      </p>
    )
  return (
    <>
      {createElement(
        'nga-tools',
        { key: toolSlug },
        <>
          {page ? (
            <noscript><p>Enable JavaScript to use the {page.name} interactive editor.</p></noscript>
          ) : (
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
          )}
          <p role="status">Opening tools…</p>
        </>,
      )}
      {page && <ToolSeoContent page={page} />}
    </>
  )
}
