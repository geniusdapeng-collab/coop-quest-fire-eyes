import { Routes, Route } from 'react-router'
import Home from './pages/FireHome'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
    </Routes>
  )
}
