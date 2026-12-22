import { GameCanvas } from './ui/GameCanvas'
import { Hud } from './ui/Hud'
import { useGame } from './ui/useGame'

function App() {
  const game = useGame()
  return (
    <main className="fixed inset-0 overflow-hidden bg-[#0b0f0e]">
      <GameCanvas game={game} />
      <Hud
        hud={game.hud}
        showComplete={game.showComplete}
        onBuyCollect={game.buyCollect}
        onToggleCollect={game.toggleCollect}
        onFollowCamera={game.followCamera}
        onNextLevel={game.goNextLevel}
        onDismissComplete={game.dismissComplete}
        onNewGame={game.startNewGame}
      />
    </main>
  )
}

export default App
