import { Seo } from '../../../components/common/Seo'
import { CheckoutForm } from '../components/CheckoutForm'

export default function CheckoutPage() {
  return (
    <div className="container-page py-10 lg:py-14">
      <Seo title="Checkout" path="/checkout" noindex />
      <h1 className="mb-10 font-serif text-4xl text-charcoal lg:text-5xl">Checkout</h1>
      <CheckoutForm />
    </div>
  )
}
