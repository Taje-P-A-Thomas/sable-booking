import type { ImageSourcePropType } from 'react-native';

/**
 * A real photo of each venue type, from Unsplash under the Unsplash License
 * (free to use, no attribution required; credits kept in assets/venues/CREDITS.md).
 * Venues without a photo fall back to the drawn VenueArt illustration.
 */
export const venuePhotos: Record<string, ImageSourcePropType> = {
  halcyon: require('../../assets/venues/halcyon.jpg'),
  fade: require('../../assets/venues/fade.jpg'),
  lacquer: require('../../assets/venues/lacquer.jpg'),
  driftwood: require('../../assets/venues/driftwood.jpg'),
  ember: require('../../assets/venues/ember.jpg'),
  palisade: require('../../assets/venues/palisade.jpg'),
  brightarch: require('../../assets/venues/brightarch.jpg'),
};
