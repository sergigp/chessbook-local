import { describe, expect, it } from 'vitest';
import type { Settings } from '@chessbook/domain/settings/settings';
import { ratingBandFor, toLichessRating } from './rating-band';

describe('toLichessRating', () => {
  it.each<[Settings['ratingSystem'], number, number]>([
    ['lichess', 1500, 1500],
    ['chesscom', 1499, 1699],
    ['chesscom', 1500, 1650],
    ['chesscom', 2000, 2150],
    ['chesscom', 2001, 2101],
    ['fide', 1500, 1750],
    ['uscf', 1500, 1700],
  ])('should convert a %s rating of %d to %d on lichess', (system, rating, lichess) => {
    expect(toLichessRating(rating, system)).toEqual(lichess);
  });
});

describe('ratingBandFor', () => {
  it.each([
    ['the bucket below in the lower half of a bucket', 1450, [1200, 1400]],
    ['the bucket above in the upper half of a bucket', 1500, [1400, 1600]],
    ['the bucket below on a bucket boundary', 1400, [1200, 1400]],
    ['the first two buckets in the lower half of the lowest bucket', 450, [0, 1000]],
    ['the first two buckets in the upper half of the lowest bucket', 800, [0, 1000]],
    ['the top two buckets above the highest bucket', 2600, [2200, 2500]],
  ])('should pick %s', (_, rating, ratings) => {
    expect(ratingBandFor({ rating, ratingSystem: 'lichess', timeControl: 'blitz' }).ratings).toEqual(ratings);
  });

  it.each<[Settings['timeControl'], string[]]>([
    ['bullet', ['bullet', 'blitz']],
    ['blitz', ['blitz', 'rapid']],
    ['rapid', ['rapid', 'classical']],
    ['classical', ['rapid', 'classical']],
  ])('should look up %s games with the next slower speed', (timeControl, speeds) => {
    expect(ratingBandFor({ rating: 1500, ratingSystem: 'lichess', timeControl }).speeds).toEqual(speeds);
  });

  it('should convert the rating to lichess and key the band by its ratings and speeds', () => {
    expect(ratingBandFor({ rating: 1500, ratingSystem: 'fide', timeControl: 'rapid' })).toEqual({
      ratings: [1600, 1800],
      speeds: ['rapid', 'classical'],
      key: '1600,1800|rapid,classical',
    });
  });
});
