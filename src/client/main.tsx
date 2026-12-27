import '@fontsource/lilita-one';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { sound } from './audio';
import './styles.css';
import './journey.css';
import './pad.css';
import { contours } from './art/pictures';

// The faint contour lines on the panels take a moment to draw, so the first picture does not wait for them.
setTimeout(() => document.documentElement.style.setProperty('--contour', `url(${contours()})`), 120);

sound.init();
createRoot(document.getElementById('root')!).render(<App />);
