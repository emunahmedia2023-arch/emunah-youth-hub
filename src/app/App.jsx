import { BrowserRouter } from 'react-router-dom';

import AppRouter from './AppRouter';
import ErrorBoundary from '../components/ErrorBoundary';
import { AuthProvider } from '../features/auth/AuthProvider';
import { ChurchProvider } from '../features/church/ChurchProvider';

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <ChurchProvider>
            <AppRouter />
          </ChurchProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}