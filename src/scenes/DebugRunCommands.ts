// Дебаг принимает проигрыш и перезапуск волны даже над витриной.
import Phaser from 'phaser';
import { DEBUG_FORFEIT_EVENT, DEBUG_RESTART_WAVE_EVENT } from '@/gameConfig';
import { RunCommands, type CommandBindings } from './RunCommands';

export class DebugRunCommands extends RunCommands {
  private readonly hasteKey?: Phaser.Input.Keyboard.Key;
  private readonly hasteNumpad?: Phaser.Input.Keyboard.Key;
  private readonly forfeitKey?: Phaser.Input.Keyboard.Key;

  constructor(bindings: CommandBindings) {
    super(bindings);
    const { scene, actions } = bindings;
    const codes = Phaser.Input.Keyboard.KeyCodes;
    this.hasteKey = scene.input.keyboard?.addKey(codes.PLUS);
    this.hasteNumpad = scene.input.keyboard?.addKey(codes.NUMPAD_ADD);
    bindings.hud.onHasteCycle?.(actions.cycleHaste);
    this.forfeitKey = scene.input.keyboard?.addKey(codes.F);
    scene.events.on(DEBUG_FORFEIT_EVENT, actions.forfeit);
    // До WaveManager.bind: на том же событии сначала закрываем магазин, затем объявляем волну.
    scene.events.on(DEBUG_RESTART_WAVE_EVENT, actions.restartWave);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(DEBUG_FORFEIT_EVENT, actions.forfeit);
      scene.events.off(DEBUG_RESTART_WAVE_EVENT, actions.restartWave);
    });
  }

  override hastePressed(): boolean {
    const down = (key?: Phaser.Input.Keyboard.Key) => !!key && Phaser.Input.Keyboard.JustDown(key);
    return down(this.hasteKey) || down(this.hasteNumpad);
  }

  override forfeitPressed(): boolean {
    return !!this.forfeitKey && Phaser.Input.Keyboard.JustDown(this.forfeitKey);
  }
}
