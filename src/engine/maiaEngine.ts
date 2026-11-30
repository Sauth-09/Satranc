import { Chess, PieceSymbol, Square } from 'chess.js';
import { Maia3, MoveCandidate } from 'maia3-js/web';
import { BotDifficulty, selectBotMove } from './chessBot';

export type MaiaElo = 1100 | 1500 | 1900 | 2200;

export type MaiaLoadState = 'idle' | 'loading' | 'ready' | 'fallback';

export interface MaiaMovePrediction {
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
  winProbability: number | null;
  candidates: MoveCandidate[];
  engineSource: 'maia3' | 'fallback';
}

function mapEloToFallbackDifficulty(elo: MaiaElo): BotDifficulty {
  if (elo <= 1200) return 'easy';
  if (elo <= 1700) return 'medium';
  return 'hard';
}

function parseUciMove(uci: string): { from: Square; to: Square; promotion?: PieceSymbol } {
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const promo = uci.length > 4 ? (uci[4] as PieceSymbol) : undefined;
  return { from, to, promotion: promo };
}

class MaiaEngineManager {
  private instance: Maia3 | null = null;
  private loadPromise: Promise<void> | null = null;
  private state: MaiaLoadState = 'idle';
  private listeners = new Set<(state: MaiaLoadState, progress: number) => void>();
  private progress = 0;

  public subscribe(listener: (state: MaiaLoadState, progress: number) => void): () => void {
    this.listeners.add(listener);
    listener(this.state, this.progress);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(state: MaiaLoadState, progress: number) {
    this.state = state;
    this.progress = progress;
    this.listeners.forEach((cb) => cb(state, progress));
  }

  public getState(): MaiaLoadState {
    return this.state;
  }

  public async ensureLoaded(): Promise<boolean> {
    if (this.state === 'ready' && this.instance?.isLoaded()) {
      return true;
    }
    if (this.state === 'fallback') {
      return false;
    }
    if (this.loadPromise) {
      await this.loadPromise;
      return this.state === 'ready';
    }

    this.notify('loading', 0);

    this.loadPromise = (async () => {
      try {
        const baseUrl = import.meta.env.BASE_URL || '/';
        const maia = new Maia3({
          variant: '5m',
          url: `${baseUrl}models/maia3_5m.onnx`,
          wasmPaths: `${baseUrl}ort/`,
          executionProviders: ['wasm'],
          numThreads: 1,
          simd: true,
          temperature: 0.15,
          topK: 3,
          onProgress: (loaded, total) => {
            if (total > 0) {
              const pct = Math.min(99, Math.round((loaded / total) * 100));
              this.notify('loading', pct);
            }
          },
        });

        await maia.load();
        this.instance = maia;
        this.notify('ready', 100);
      } catch (err) {
        console.warn('[Maia-3] WebAssembly/ONNX yüklenemedi, yedek motora geçiliyor:', err);
        this.instance = null;
        this.notify('fallback', 0);
      } finally {
        this.loadPromise = null;
      }
    })();

    await this.loadPromise;
    return this.state === 'ready';
  }

  public async predictMove(params: {
    fen: string;
    priorMoves: string[];
    elo: MaiaElo;
  }): Promise<MaiaMovePrediction | null> {
    const { fen, priorMoves, elo } = params;
    const ready = await this.ensureLoaded();

    if (ready && this.instance) {
      try {
        const recentMoves = priorMoves.slice(-16);
        const result = await this.instance.predict({
          fen,
          priorMoves: recentMoves.length > 0 ? recentMoves : undefined,
          selfElo: elo,
          oppoElo: elo,
          temperature: elo <= 1500 ? 0.25 : 0.05,
          topK: 3,
        });

        const parsed = parseUciMove(result.bestMove);
        const checkChess = new Chess(fen);
        const valid = checkChess.moves({ verbose: true }).some(
          (m) =>
            m.from === parsed.from &&
            m.to === parsed.to &&
            (!parsed.promotion || m.promotion === parsed.promotion),
        );

        if (valid) {
          return {
            from: parsed.from,
            to: parsed.to,
            promotion: parsed.promotion,
            winProbability: result.winProbability,
            candidates: result.candidates,
            engineSource: 'maia3',
          };
        }
      } catch (err) {
        console.warn('[Maia-3] Tahmin sırasında hata, yedek motor kullanılıyor:', err);
      }
    }

    const fallback = selectBotMove(fen, mapEloToFallbackDifficulty(elo));
    if (!fallback) return null;
    return {
      from: fallback.from,
      to: fallback.to,
      promotion: fallback.promotion,
      winProbability: null,
      candidates: [],
      engineSource: 'fallback',
    };
  }
}

export const maiaEngine = new MaiaEngineManager();
