// Photos of real animals for the invented ones in the demo. All are CC BY 2.0, found through Open Images, and cropped. Credits are printed on every card and listed in photos.html.
// kind, where the face is from left to right, photographer, the photographer's title, page.
export const STOCK = {
  Bobby: ["dog", 0.47, "jeffreyw", "Worried puppy is worried.", "https://www.flickr.com/photos/jeffreyww/5239122005"],
  Mochi: ["cat", 0.5, "jeffreyw", "pick me, I promise to be a good kitty", "https://www.flickr.com/photos/jeffreyww/4799361393"],
  Lucky: ["dog", 0.5, "Torsten Behrens", "2015-04-09 um 18-36-22", "https://www.flickr.com/photos/torsten-behrens/16983511480"],
  Milo: ["cat", 0.48, "Lachlan Donald", "Sup?", "https://www.flickr.com/photos/lox/9410749962"],
  Oyen: ["cat", 0.48, "José Moutinho", "Golden kitten", "https://www.flickr.com/photos/jamoutinho/5917807945"],
  Kopi: ["dog", 0.52, "pslim", "Toto at backyard", "https://www.flickr.com/photos/bbbsheep/3381261364"],
  Tompok: ["cat", 0.5, "Frank Hemme", "contento", "https://www.flickr.com/photos/franciscodelossantos/3652430593"],
  Bruno: ["dog", 0.42, "Martin Pettitt", "Sax", "https://www.flickr.com/photos/mdpettitt/4185207727"],
  Comel: ["cat", 0.5, "Delwin Steven Campbell", "On the Bed.", "https://www.flickr.com/photos/thecampbell/541532913"],
  Rusty: ["dog", 0.5, "Timo Heinz", "Photowalk_35mm (31 von 33)", "https://www.flickr.com/photos/timoheinz/15492176341"],
  Teh: ["cat", 0.33, "Timothy Vollmer", "my buddy Mac", "https://www.flickr.com/photos/sixteenmilesofstring/16253051344"],
  Biskut: ["dog", 0.5, "fugzu", "Danko", "https://www.flickr.com/photos/70253321@N00/19162833969"],
  Pandan: ["cat", 0.38, "Adam D.", "Mustache 6/365", "https://www.flickr.com/photos/adam10414/4984629727"],
  Satay: ["dog", 0.3, "juliegomoll", "march06 019", "https://www.flickr.com/photos/juliegomoll/840605773"],
  Cendol: ["cat", 0.42, "Callum Hoare", "White Cat (120118) (WB600)", "https://www.flickr.com/photos/c-hoare/5538330636"],
  Boba: ["dog", 0.5, "Scott Schram", "Lacy", "https://www.flickr.com/photos/schram/2242712631"],
  Roti: ["cat", 0.5, "~Pawsitive~Candie_N", "Copper", "https://www.flickr.com/photos/scjn/4172907224"],
  Kicap: ["dog", 0.33, "David Ensor", "DSC05193", "https://www.flickr.com/photos/dbensor/7791784156"],
  Kaya: ["cat", 0.5, "Horacio Maria", "No es una gata cualquiera...", "https://www.flickr.com/photos/horaciovs/7019541657"],
  Coco: ["dog", 0.38, "@gletham GIS, Social, Mobile Tech Images", "Zoe!", "https://www.flickr.com/photos/gisuser/5027244718"]
};
const own = (name, kind) => Object.hasOwn(STOCK, name) && STOCK[name][0] === String(kind).toLowerCase() ? STOCK[name] : null;
export const stockURL = (name, kind) => own(name, kind) && `photos/${name.toLowerCase()}.jpg`;
export const face = (name, kind) => own(name, kind)?.[1] ?? .5;
export const credit = (name, kind) => own(name, kind) ? `Photo: ${own(name, kind)[2]}, CC BY 2.0` : '';
