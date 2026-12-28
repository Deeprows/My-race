export default {
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        receiver: 'receiver.html',
        controller: 'controller.html',
        connectivity: 'connectivity.html'
      }
    }
  }
};
