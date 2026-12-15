import '../css/app.css';
import { createInertiaApp } from '@inertiajs/react';
import { createRoot } from 'react-dom/client';
import AppLayout from './Layouts/AppLayout';

const pages = import.meta.glob('./Pages/**/*.jsx');

createInertiaApp({
    title: (title) => (title ? `${title} · ALTRIX POS` : 'ALTRIX POS'),
    resolve: async (name) => {
        const loader = pages[`./Pages/${name}.jsx`];
        if (!loader) {
            throw new Error(`Page not found: ${name}`);
        }
        const module = await loader();
        const component = module.default;
        if (component.layout === undefined && !name.startsWith('Auth/')) {
            component.layout = (child) => <AppLayout>{child}</AppLayout>;
        }
        return component;
    },
    setup({ el, App, props }) {
        createRoot(el).render(<App {...props} />);
    },
    progress: { color: '#e3940f' },
});
