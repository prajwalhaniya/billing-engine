
function Loader() {
  return (
    <div className="loader-overlay fixed inset-0 flex items-center justify-center bg-white bg-opacity-50 z-50">
      <div className="loader-spinner border-4 border-gray-300 border-t-transparent rounded-full w-12 h-12 animate-spin"></div>
    </div>
  );
}

export default Loader;
