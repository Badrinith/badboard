const { familyFor } = require('./family');

test('familyFor returns the plugin prefix before the colon', () => {
  expect(familyFor('superpowers:brainstorming')).toBe('superpowers');
  expect(familyFor('anthropic-skills:pptx')).toBe('anthropic-skills');
});

test('familyFor falls back to personal for ids with no colon', () => {
  expect(familyFor('init')).toBe('personal');
  expect(familyFor('artifact-design')).toBe('personal');
});
