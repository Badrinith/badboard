import { render, screen } from '@testing-library/react';
import { test, expect } from 'vitest';
import SkillMap from './SkillMap';

const SKILLS = [
  { id: 'superpowers:brainstorming', family: 'superpowers', usageCount: 3 },
  { id: 'superpowers:writing-plans', family: 'superpowers', usageCount: 2 },
  { id: 'init', family: 'personal', usageCount: 1 },
];
const LINKS = [
  { source: 'superpowers:brainstorming', target: 'superpowers:writing-plans', weight: 2 },
  { source: 'superpowers:brainstorming', target: 'unknown-skill', weight: 1 },
];

test('renders one node per skill and drops links to skills not in the catalog', () => {
  const { container } = render(<SkillMap skills={SKILLS} links={LINKS} />);
  expect(container.querySelectorAll('.sknode')).toHaveLength(3);
  expect(container.querySelectorAll('line')).toHaveLength(1);
  expect(screen.getByText('brainstormi…')).toBeInTheDocument();
  expect(screen.getByText('init')).toBeInTheDocument();
});

test('truncates long node labels so real skill names do not overlap in the map', () => {
  const skills = [{ id: 'superpowers:finishing-a-development-branch', family: 'superpowers', usageCount: 2 }];
  render(<SkillMap skills={skills} links={[]} />);
  expect(screen.getByText('finishing-a…')).toBeInTheDocument();
  expect(screen.queryByText('finishing-a-development-branch')).not.toBeInTheDocument();
});

test('renders a legend entry per distinct family', () => {
  render(<SkillMap skills={SKILLS} links={[]} />);
  const svg = screen.getByRole('img', { name: 'Skill constellation map' });
  const legend = svg.closest('.skmap').querySelector('.sklegend');
  expect(legend.textContent).toContain('superpowers');
  expect(legend.textContent).toContain('personal');
});
