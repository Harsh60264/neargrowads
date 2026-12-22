import { createElement, useEffect, useState } from 'react'
import { getToolPathById, getToolSeoBySlug, TOOL_SEO_PAGES, type ToolSeoPage } from '../../data/toolSeo'
import './toolSeoContent.css'

const path = '/nga-tools/tools.js'

function ToolSeoContent({ page }: { page: ToolSeoPage }) {
  const related = page.related
    .map((id) => getToolPathById(id))
    .filter((href): href is string => href !== undefined);
  if (page.id !== 'market') {
    return (
      <article className="ng-tool-seo">
        <nav aria-label="Breadcrumb">
          <ol>
            <li><a href="/">Home</a></li>
            <li><a href="/tools">Tools</a></li>
            <li aria-current="page">{page.name}</li>
          </ol>
        </nav>
        <div className="ng-tool-seo-intro">
          <h1>{page.h1}</h1>
        </div>
        <section>
          <h2>{page.seoHeading ?? page.name}</h2>
          <p>{page.introduction}</p>
          <p>{page.useCase}</p>
          <ul>{page.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
        </section>
      </article>
    );
  }
  return (
    <article className="ng-tool-seo">
      <nav aria-label="Breadcrumb">
        <ol>
          <li><a href="/">Home</a></li>
          <li><a href="/tools">Tools</a></li>
          <li aria-current="page">{page.name}</li>
        </ol>
      </nav>
      <div className="ng-tool-seo-intro">
        <h1>{page.h1}</h1>
        <p>{page.introduction}</p>
      </div>
      <section>
        <h2>Benefits and use cases</h2>
        <p>{page.useCase}</p>
      </section>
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
        <h2>Key features</h2>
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
  const page = toolSlug ? getToolSeoBySlug(toolSlug) : undefined
  const [error, setError] = useState(false)
  const [toolReady, setToolReady] = useState(!page)
  useEffect(() => {
    let active = true
    let openObserver: MutationObserver | undefined
    let openTimeout: number | undefined
    setError(false)
    setToolReady(!page)
    const alreadyDefined = Boolean(customElements.get('nga-tools'))
    const clearToolState = () => {
      if (!page) return
      const currentUrl = new URL(window.location.href)
      if (currentUrl.searchParams.get('tool') === page.id) {
        currentUrl.searchParams.delete('tool')
        window.history.replaceState(window.history.state, '', currentUrl)
      }
    }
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
      clearToolState()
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
        const host = document.querySelector('nga-tools')
        const shadowRoot = host?.shadowRoot
        if (!shadowRoot) {
          clearToolState()
          setError(true)
          return
        }
        const finishWhenOpen = () => {
          const toolName = page.name.trim().toLocaleLowerCase()
          const dialogOpen = Boolean(shadowRoot.querySelector('dialog[open]'))
          const matchingHeading = Array.from(shadowRoot.querySelectorAll('h1, h2, h3')).some(
            (heading) => heading.textContent?.trim().toLocaleLowerCase().includes(toolName),
          )
          const matchingFrame = Array.from(shadowRoot.querySelectorAll('iframe')).some(
            (frame) => frame.title.trim().toLocaleLowerCase().includes(toolName),
          )
          if (!dialogOpen && !matchingHeading && !matchingFrame) return
          openObserver?.disconnect()
          if (openTimeout !== undefined) window.clearTimeout(openTimeout)
          clearToolState()
          setToolReady(true)
        }
        openObserver = new MutationObserver(finishWhenOpen)
        openObserver.observe(shadowRoot, {
          attributes: true,
          attributeFilter: ['open'],
          characterData: true,
          childList: true,
          subtree: true,
        })
        openTimeout = window.setTimeout(() => {
          if (!active) return
          openObserver?.disconnect()
          clearToolState()
          setError(true)
        }, 10_000)
        if (alreadyDefined) window.dispatchEvent(new PopStateEvent('popstate'))
        finishWhenOpen()
      })
    }

    return () => {
      active = false
      openObserver?.disconnect()
      if (openTimeout !== undefined) window.clearTimeout(openTimeout)
      script.removeEventListener('error', fail)
      clearToolState()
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
      {page && <ToolSeoContent page={page} />}
      {createElement(
        'nga-tools',
        { key: toolSlug },
        <>
          {page ? (
            <noscript><p>Enable JavaScript to use the {page.name} interactive editor.</p></noscript>
          ) : (
            <noscript>
              <section>
                <h1>{TOOL_SEO_PAGES.length} free tools for business, design and marketing</h1>
                <p>
                  NearGrow Ads offers photo and video editing, business cards, posters, QR codes,
                  invoices, sales tools, and business and marketing calculators.
                </p>
                <p>Categories: Design &amp; media, QR &amp; sharing, Calculators, Business, and Marketing.</p>
                <ul>
                  {TOOL_SEO_PAGES.map((tool) => <li key={tool.id}>{tool.name}</li>)}
                </ul>
              </section>
            </noscript>
          )}
          {page && !toolReady && <p role="status">Opening tools…</p>}
        </>,
      )}
    </>
  )
}
