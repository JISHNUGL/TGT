export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-organic-accent/20 to-organic-white">
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-4xl font-bold text-organic-primary text-center mb-8">
          Welcome to Organic E-commerce
        </h1>
        <p className="text-center text-organic-secondary mb-12">
          Premium organic products for conscious consumers
        </p>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="card">
            <h3 className="text-xl font-semibold text-organic-primary mb-4">Fresh Products</h3>
            <p className="text-gray-600">100% organic and sustainably sourced products</p>
          </div>
          
          <div className="card">
            <h3 className="text-xl font-semibold text-organic-primary mb-4">B2B Solutions</h3>
            <p className="text-gray-600">Bulk ordering and business accounts available</p>
          </div>
          
          <div className="card">
            <h3 className="text-xl font-semibold text-organic-primary mb-4">Fast Delivery</h3>
            <p className="text-gray-600">Quick and reliable shipping nationwide</p>
          </div>
        </div>
      </div>
    </div>
  )
}
