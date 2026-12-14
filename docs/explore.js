(() => {
  'use strict';
  const video = document.getElementById('trailer');
  document.getElementById('watch').addEventListener('click', () => {
    video.focus({preventScroll:true});
    video.play().catch(() => video.focus());
  });

  // The full gallery and all ten recipes stay readable without JavaScript.
  const gallery = document.querySelector('.gallerySwitch');
  const scenes = Array.from(document.querySelectorAll('.scenes figure'));
  function chooseScene(index) {
    scenes.forEach((scene, i) => {
      scene.hidden = i !== index;
      gallery.children[i].setAttribute('aria-pressed', i === index);
    });
  }
  scenes.forEach((scene, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = scene.dataset.label;
    button.addEventListener('click', () => chooseScene(i));
    gallery.append(button);
  });
  chooseScene(0);
  gallery.hidden = false;

  const select = document.getElementById('pick-recipe');
  const recipes = Array.from(document.querySelectorAll('.fusionPath'));
  recipes.forEach((recipe, i) => {
    const label = String(i + 1).padStart(2, '0') + '  /  ' + recipe.querySelector('h3').textContent;
    select.add(new Option(label, String(i)));
  });
  function chooseRecipe(offset) {
    const index = (select.selectedIndex + offset + recipes.length) % recipes.length;
    select.selectedIndex = index;
    recipes.forEach((recipe, i) => { recipe.hidden = i !== index; });
  }
  document.getElementById('previous-recipe').addEventListener('click', () => chooseRecipe(-1));
  document.getElementById('next-recipe').addEventListener('click', () => chooseRecipe(1));
  select.addEventListener('change', () => chooseRecipe(0));
  chooseRecipe(0);
  select.parentElement.hidden = false;
})();
