/**
 * Country summaries of the household surveys behind the maps, from Table 1 of
 * Hougni et al. (2026). Only these published summaries are used: the app holds
 * no survey records.
 */
export type SurveyRow = {
  period: string;
  sample: number;
  under05: number;
  under1: number;
  median: number;
  mean: number;
};

const row = (
  period: string,
  sample: number,
  under05: number,
  under1: number,
  median: number,
  mean: number,
): SurveyRow => ({ period, sample, under05, under1, median, mean });

export const SURVEYS: Record<string, SurveyRow> = {
  BEN: row("2018-2021", 7461, 24.9, 40.0, 1.3, 4.7),
  BFA: row("2014-2021", 5619, 6.5, 18.8, 2.3, 3.3),
  CIV: row("2018-2021", 13913, 8.9, 17.7, 2.9, 6.6),
  ETH: row("2011-2021", 12745, 44.5, 67.9, 0.6, 1.1),
  GHA: row("2012-2017", 5946, 13.9, 30.8, 1.6, 2.7),
  GNB: row("2018-2021", 5774, 41.1, 42.8, 1.0, 11.8),
  MWI: row("2010-2019", 23223, 51.7, 82.8, 0.5, 0.7),
  MLI: row("2014-2021", 14375, 8.7, 16.7, 3.7, 7.6),
  NER: row("2014-2021", 7664, 7.4, 19.2, 2.3, 3.5),
  NGA: row("2010-2018", 11076, 26.2, 43.0, 1.3, 2.9),
  RWA: row("2020", 10112, 80.1, 92.3, 0.2, 0.4),
  SEN: row("2018-2021", 5257, 14.7, 24.8, 2.0, 4.3),
  TZA: row("2008-2020", 11978, 26.3, 46.9, 1.1, 2.2),
  TGO: row("2018-2021", 7228, 21.4, 40.8, 1.2, 3.6),
  UGA: row("2005-2019", 14932, 29.3, 55.4, 0.8, 1.6),
  ZMB: row("2012-2019", 22620, 12.0, 30.8, 1.5, 2.1),
};

/** Headline figures as printed in the paper. */
export const PAPER = {
  farms: 75e6,
  farmsLow: 49e6,
  farmsHigh: 131e6,
  under05: 24e6,
  under1: 40e6,
  medianHa: 0.9,
  meanHa: 1.7,
};
