import { Moon, Sun } from 'lucide-react';

import { useTheme } from '../../lib/theme.jsx';
import { IconButton } from '../ui/index.js';

/** Quick dark/light switch for guests (signed-in users also get "System" in the account menu). */
export function ThemeToggle() {
  const { theme, setChoice } = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <IconButton
      label={`Switch to ${next} theme`}
      onClick={() => setChoice(next)}
      data-testid="theme-toggle"
    >
      {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </IconButton>
  );
}
