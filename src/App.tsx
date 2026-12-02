import { Routes, Route } from 'react-router'
import Home from './pages/GenerativeHome'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
    </Routes>
  )
}
