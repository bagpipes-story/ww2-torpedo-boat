// 絵を作る列（assets/fx-art-queue）が 1 コマに使う時間。何も import しない。
/** 1 コマに使う ms（1 つの仕事は必ず進める）: 下限・コマの間に対する割合・上限。低電力モードの 30 コマの端末でも、作り終える秒が 2 倍に延びない */
const FX_ART_BUDGET = { min: 10, share: 0.38, max: 14 } as const;
export const artBudgetMs = (frameMs: number): number => Math.min(FX_ART_BUDGET.max, Math.max(FX_ART_BUDGET.min, FX_ART_BUDGET.share * (frameMs > 0 ? frameMs : 0)));
