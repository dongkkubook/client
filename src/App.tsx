import PaperStage from './components/paper/PaperStage'
import { sampleScene } from './stage-engine/scenes/sample'

export default function App() {
  return (
    <main className="flex min-h-dvh flex-col">
      <h1>동꾸북</h1>
      <p>아이의 그림과 목소리로 만드는 동화책</p>
      <PaperStage scene={sampleScene} />
    </main>
  )
}
