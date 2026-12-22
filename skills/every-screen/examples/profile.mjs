export default {
  url: 'http://localhost:3000/',
  soft: true,
  ready: () => document.readyState === 'complete' && !document.querySelector('#loading'),
  firstScreen: { '/': ['main .primary-button'] },
  loader: { selector: '#loading', block: ['*main*.js*'] },
  languages: {
    es: async () => { document.querySelector('button[lang=es]').click(); await new Promise(done => setTimeout(done, 800)); },
  },
  pages: [
    { path: '/', at: ['#pricing', 'footer'] },
    { path: '/sign-in' },
    { path: '/checkout', before: () => sessionStorage.setItem('cart', '{"plan":"basic"}'), settle: 2500 },
  ],
};
