import { createContext } from 'react'

/** The page is drawn in the window over a chat, which hides the browser's own toolbar. */
export const BrowserInWindowContext = createContext(false)
