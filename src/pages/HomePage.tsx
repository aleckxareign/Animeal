import Hero from '../components/home/Hero'
import TrustStrip from '../components/home/TrustStrip'
import MobileShowcases from '../components/home/MobileShowcases'
import ScientificNutritionSection from '../components/home/ScientificNutritionSection'
import FoodLibraryShowcase from '../components/home/FoodLibraryShowcase'
import WellnessShowcase from '../components/home/WellnessShowcase'
import NearbyVets from '../components/home/NearbyVets'
import FinalCta from '../components/home/FinalCta'

export default function HomePage() {
  return (
    <>
      <div className="flex min-h-[calc(100dvh-4rem)] sm:min-h-[calc(100dvh-4.25rem)] flex-col justify-between bg-background">
        <Hero className="flex-1" />
        <TrustStrip />
      </div>
      <MobileShowcases />
      <ScientificNutritionSection />
      <FoodLibraryShowcase />
      <WellnessShowcase />
      <NearbyVets />
      <FinalCta />
    </>
  )
}
