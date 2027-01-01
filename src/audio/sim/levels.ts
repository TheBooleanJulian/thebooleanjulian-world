/** Made by tools/match-levels.mjs: run it again after a change to the simulation or the loops. */

/** What to add to each live voice, in dB, to make it as loud as its loops over the listening page's automatic run. */
export const LEVELS: Record<string, number> = {
  '1zr-fae': 0.5, 'l15b': 1.3, 'r16b': 0.4, 'l15b-turbo': -0.1, 'l15z': 1.3, 'smartstream-16': -1.2, 'gamma-16t': -3.1, '2nr-fe': -0.7,
  '2nr-ve': 0.9, 'hr16de': 1.2, 'b38': -0.8, '2zr-fae': -0.4, 'm20a-fks': -1, 'pe-vps': 0.2, 'py-vps': 2.5, '3zr-fae': 0.2,
  'mr20dd': 0.6, '2ar-fe': -0.6, 'a25a-fks': 0.2, '2tr-fe': 0.7, 'm274': -1.2, 'm254': -1.1, 'b48': -2.5, 'b58': -1.4,
  'ecoboost-23': -2.8, 'lambda-35': -2.6, 'om654': -2.3, 'om654-van': -2.4, 'smartstream-d22': -1.1, '1kd-ftv': -1.4, 'yd25': -1.2, '2gd-ftv': -2.2,
  '1gd-ftv': 0.7, '4jj3': -0.9, '4n16': -0.9, 'ecoblue-20': -0.7, '4jj1': -1.5, 'n04c': 1.4, 'n04c-bus': 0.8, '4p10': -2,
  '4hk1': 0.8, 'zd30': -0.1, '6hk1': -2, 'j08e': -1.4, '6m60': 0.2, 'dc13': -1.2, 'd13': -0.8, '6uz1': -3.7,
  'e13c': -0.4, 'd08': 0.4, 'd9b': -2.8, 'om906': -0.5, 'dc9': -0.6, 'd20': -2.1, 'isl9': -2.3, 'isl9-coach': -1.4,
  '2zr-fxe': 1, 'a25a-fxs': -0.6, 'm20a-fxs': 1.1, '1nz-fxe': -0.6, '2ar-fxe': 0.8, 'leb-ehev': 1.1, 'leb-idcd': 0.4, 'lfa': 0.3,
  'hr12de': -0.3, 'kappa-16': 0.1, 'd5f': -3.4, 'nc42': -1.5, 'y15': 0.2, 'wave125': 0.7, 'rs150': 0.2, 'bluecore': 0.9,
  'esp': 0.4, 'xmax300': -0.6, 'ex400': -1.3, 'r1250': -0.4, 'f800': -0.1, 'rear': -14.8, 'blade': -13, 'bladeS': -12.5,
  'dual': -13.5, 'bladeM': -13.4, 'kona': -12.4, 'van': -11.5, 'taycan': -15.1, 'hub': -10.1, 'i3': -1.6, 'i4': -0.1,
  'i4t': -2.6, 'flat4': -1.1, 'i6': -0.4, 'v6': -3, 'v8': -0.8, 'diesel6': -1.8, 'ev': -14.9,
};
/** The same for the loops of passing traffic, as gains: petrol, diesel, electric. */
export const HUMS = [0.96, 1.071, 0.397];
