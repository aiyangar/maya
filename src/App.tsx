import { GameCanvas } from './ui/GameCanvas'
import { ClosingScreen, Hud } from './ui/Hud'
import { LevelSelect } from './ui/LevelSelect'
import { useGame } from './ui/useGame'

function App() {
  const game = useGame()
  return (
    <main className="fixed inset-0 overflow-hidden bg-[#0b0f0e]">
      {game.screen === 'select' && <LevelSelect progress={game.progress} onSelect={game.startLevel} />}
      {game.screen === 'playing' && (
        <>
          <GameCanvas game={game} />
          <Hud
            hud={game.hud}
            showComplete={game.showComplete}
            onBuyCollect={game.buyCollect}
            onToggleCollect={game.toggleCollect}
            onFollowCamera={game.followCamera}
            onNextLevel={game.goNextLevel}
            onDismissComplete={game.dismissComplete}
            onLevels={game.goToLevels}
          />
        </>
      )}
      {game.screen === 'finished' && (
        <ClosingScreen lifetimeScore={game.progress.lifetimeScore} onLevels={game.goToLevels} />
      )}
    </main>
  )
}

export default App
