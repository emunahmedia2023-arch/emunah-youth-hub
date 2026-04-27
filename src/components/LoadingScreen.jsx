export default function LoadingScreen({ message = 'Loading...' }) {
  return (
    <main className="loading-screen">
      <div className="spinner" />
      <p>{message}</p>
    </main>
  );
}