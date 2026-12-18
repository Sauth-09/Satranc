import { Chess, PieceSymbol, Square } from 'chess.js';
import { Maia3, MoveCandidate, MoveWdl } from 'maia3-js/web';
import { analyzePositionFallback, BotDifficulty, selectBotMove } from './chessBot';

export type MaiaLoadState = 'idle' | 'loading' | 'ready' | 'fallback';

export interface EnrichedCandidate {
  uci: string;
  san: string;
  probability: number;
  wdl: MoveWdl;
  winProbability: number;
}

interface MaiaMovePrediction {
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
  wdl: MoveWdl | null;
  winProbability: number | null;
  candidates: EnrichedCandidate[];
  engineSource: 'maia3' | 'fallback';
}

function mapEloToFallbackDifficulty(elo: number): BotDifficulty {
  if (elo <= 900) return 'easy';
  if (elo <= 1550) return 'medium';
  if (elo <= 2000) return 'hard';
  return 'master';
}

function resolveMaiaPlayProfile(
  elo: number,
  styleTemperature: number,
): { modelElo: number; temperature: number } {
  const styleOffset =
    styleTemperature <= 0.05 ? -0.12 : styleTemperature <= 0.25 ? 0 : 0.25;

  if (elo <= 900) {
    // Kolay: lowest Maia-3 bin with wide human sampling so beginners can win reliably
    return { modelElo: 600, temperature: Math.max(1.85, 2.2 + styleOffset) };
  }
  if (elo <= 1550) {
    // Orta: balanced casual/intermediate human play
    return { modelElo: 1000, temperature: Math.max(1.0, 1.3 + styleOffset) };
  }
  if (elo <= 2000) {
    // Zor: sharp club-level challenge
    return { modelElo: Math.max(1750, elo), temperature: Math.max(0.15, 0.4 + styleOffset) };
  }
  // Usta: peak accuracy
  return { modelElo: elo, temperature: Math.max(0, 0.12 + styleOffset) };
}

function parseUciMove(uci: string): { from: Square; to: Square; promotion?: PieceSymbol } {
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const promo = uci.length > 4 ? (uci[4] as PieceSymbol) : undefined;
  return { from, to, promotion: promo };
}

function uciToSan(fen: string, uci: string): string {
  try {
    const parsed = parseUciMove(uci);
    const temp = new Chess(fen);
    const mv = temp.move({
      from: parsed.from,
      to: parsed.to,
      promotion: parsed.promotion,
    });
    return mv.san;
  } catch {
    return uci;
  }
}

function enrichCandidates(fen: string, candidates: MoveCandidate[]): EnrichedCandidate[] {
  return candidates.map((c) => ({
    uci: c.uci,
    san: uciToSan(fen, c.uci),
    probability: c.probability,
    wdl: c.wdl,
    winProbability: c.winProbability,
  }));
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
          topK: 5,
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
    elo: number;
    temperature?: number;
    topK?: number;
    purpose?: 'play' | 'analysis';
  }): Promise<MaiaMovePrediction | null> {
    const {
      fen,
      priorMoves,
      elo,
      temperature = 0.15,
      topK = 5,
      purpose = 'play',
    } = params;
    const isAnalysis = purpose === 'analysis';
    const resolved = isAnalysis
      ? { modelElo: elo, temperature }
      : resolveMaiaPlayProfile(elo, temperature);
    const ready = await this.ensureLoaded();

    if (ready && this.instance) {
      let result = null;
      try {
        result = await this.instance.predict({
          fen,
          priorMoves: priorMoves.length > 0 ? priorMoves : undefined,
          selfElo: resolved.modelElo,
          oppoElo: resolved.modelElo,
          temperature: resolved.temperature,
          topK,
        });
      } catch (err) {
        if (priorMoves.length > 0) {
          try {
            result = await this.instance.predict({
              fen,
              selfElo: resolved.modelElo,
              oppoElo: resolved.modelElo,
              temperature: resolved.temperature,
              topK,
            });
          } catch (retryErr) {
            console.warn('[Maia-3] Tahmin sırasında hata, yedek motor kullanılıyor:', retryErr);
          }
        } else {
          console.warn('[Maia-3] Tahmin sırasında hata, yedek motor kullanılıyor:', err);
        }
      }

      if (result) {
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
            wdl: result.wdl,
            winProbability: result.winProbability,
            candidates: enrichCandidates(fen, result.candidates),
            engineSource: 'maia3',
          };
        }
      }
    }

    const analysis = analyzePositionFallback(fen, topK);
    const chosenMove = isAnalysis
      ? (analysis?.bestMove ?? null)
      : selectBotMove(fen, mapEloToFallbackDifficulty(elo));
    const move = chosenMove ?? analysis?.bestMove ?? null;
    if (!move) return null;

    return {
      from: move.from,
      to: move.to,
      promotion: move.promotion,
      wdl: analysis?.wdl ?? null,
      winProbability: analysis?.winProbability ?? null,
      candidates: analysis?.candidates ?? [],
      engineSource: 'fallback',
    };
  }
}

export const maiaEngine = new MaiaEngineManager();
