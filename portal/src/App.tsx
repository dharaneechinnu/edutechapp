import { useEffect, useState } from 'react'
import { Footer, Header } from './Chrome'
import { Result } from './Result'
import { Search } from './Search'

/** Two pages: "/" to look up an ID, and "/c/<ID>" for one certificate. No router needed. */
function codeFromPath(path: string) {
  const m = path.match(/^\/c\/([^/?#]+)/i)
  return m ? decodeURIComponent(m[1]).toUpperCase() : null
}

export function App() {
  const [path, setPath] = useState(window.location.pathname)
  useEffect(() => {
    const on = () => setPath(window.location.pathname)
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])
  const code = codeFromPath(path)
  return (
    <div className="page">
      <Header />
      <main className="main">{code ? <Result key={code} code={code} /> : <Search />}</main>
      <Footer />
    </div>
  )
}
