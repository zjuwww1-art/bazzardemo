import React, { useEffect, useState } from 'react'
import { BazaarGame } from './BazaarGame'
import { LandlordGame } from '../landlord/ui/LandlordGame'

type Page = 'bazaar' | 'landlord'

function getPageFromHash(): Page {
  const h = window.location.hash.replace(/^#\/?/, '')
  if (h === 'landlord') return 'landlord'
  return 'bazaar'
}

export function App() {
  const [page, setPage] = useState<Page>(getPageFromHash)

  useEffect(() => {
    const onHash = () => setPage(getPageFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  function go(p: Page) {
    window.location.hash = '#/' + p
    setPage(p)
  }

  return (
    <div className="appShell">
      <aside className="sidebar">
        <div className="brand">江湖<br/>百戏</div>
        <nav className="navList">
          <div
            className={`navItem ${page==='bazaar'?'active':''}`}
            onClick={() => go('bazaar')}
          >
            <div className="navIcon">⚔</div>
            <div>
              <div className="navName">武林集市</div>
              <div className="navHint">放置战斗</div>
            </div>
          </div>
          <div
            className={`navItem ${page==='landlord'?'active':''}`}
            onClick={() => go('landlord')}
          >
            <div className="navIcon">🀄</div>
            <div>
              <div className="navName">幸运武侠房东</div>
              <div className="navHint">转轴肉鸽</div>
            </div>
          </div>
        </nav>
        <div className="sidebarFoot">v0.2</div>
      </aside>
      <main className="mainContent">
        {page === 'bazaar' && <BazaarGame />}
        {page === 'landlord' && <LandlordGame />}
      </main>
    </div>
  )
}
