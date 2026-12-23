// The things that usually live on the inside of a cupboard door.
import { backButton, bottomBar } from './ui.js';
import { h } from './util.js';

const table = (title, rows, note = null) => h('section', null, h('h2', null, title), h('dl', { class: 'facts-table' }, rows.map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))), note ? h('p', { class: 'quiet' }, note) : null);

export function kitchenScreen() {
  return {
    cls: 'kitchen',
    main: [h('h1', null, 'Kitchen cheat sheet'),
      table('Measuring', [['1 tablespoon', '3 teaspoons'], ['1/4 cup', '4 tablespoons'], ['1/3 cup', '5 tablespoons + 1 teaspoon'], ['1/2 cup', '8 tablespoons'], ['1 cup', '16 tablespoons, 8 fl oz, about 240 ml'], ['1 pint', '2 cups'], ['1 quart', '4 cups'], ['1 pound', '16 oz, about 454 g']]),
      table('Butter', [['1 stick', '1/2 cup, 8 tablespoons, 4 oz'], ['1/2 stick', '1/4 cup, 4 tablespoons'], ['1 pound', '4 sticks, 2 cups']]),
      table('Easy swaps', [
        ['1 cup buttermilk', '1 tablespoon lemon juice or vinegar, then milk to make 1 cup. Wait 5 minutes.'],
        ['1 cup self-rising flour', '1 cup flour + 1 1/2 tsp baking powder + 1/4 tsp salt'],
        ['1 cup cake flour', '1 cup flour, take out 2 tbsp, add 2 tbsp cornstarch'],
        ['1 tsp baking powder', '1/4 tsp baking soda + 1/2 tsp cream of tartar'],
        ['1 cup brown sugar', '1 cup white sugar + 1 tablespoon molasses'],
        ['1 cup sour cream', '1 cup plain yogurt'],
        ['1 tbsp fresh herbs', '1 tsp dried'],
      ], 'Check labels if someone has an allergy.'),
      table('Pans and what they hold', [['8-inch square', '8 cups, same as a 9-inch round'], ['9-inch square', '10 cups'], ['9 × 13 inch', '14 cups'], ['8-inch round', '6 cups'], ['9-inch round', '8 cups, 2 inches deep'], ['9 × 5 inch loaf', '8 cups'], ['12 muffins', 'about 6 cups']], 'To double an 8-inch square recipe, use a 9 × 13. A deeper pan needs longer in the oven, a shallower one less.'),
      table('Oven', [['300°F', '150°C'], ['325°F', '165°C'], ['350°F', '175°C'], ['375°F', '190°C'], ['400°F', '205°C'], ['425°F', '220°C'], ['450°F', '230°C']]),
      table('Cooked through', [['Chicken and turkey', '165°F'], ['Ground beef and pork', '160°F'], ['Steaks, chops and roasts', '145°F, then rest 3 minutes'], ['Fish', '145°F'], ['Egg dishes', '160°F'], ['Leftovers', '165°F']], 'Measured in the thickest part. From the US government’s food safety chart.')],
    dock: bottomBar(backButton('more')),
  };
}
