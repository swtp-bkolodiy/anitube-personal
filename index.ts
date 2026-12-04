import { registerRootComponent } from 'expo';
import { defineBackgroundTask } from './src/services/background';
import App from './App';

// Must be registered in the global scope for background fetch.
defineBackgroundTask();

registerRootComponent(App);