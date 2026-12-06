import { ReviewList } from './ReviewList.jsx';
import { ReviewSummary } from './ReviewSummary.jsx';
import { useVehicleReviews } from './useReviews.js';

/**
 * The car page's ratings block: summary from the car itself, then its reviews.
 * @param {{ vehicle: Record<string, any> }} props
 */
export function VehicleReviews({ vehicle }) {
  const reviews = useVehicleReviews(vehicle.id, vehicle.reviewCount > 0);
  return (
    <div className="flex flex-col gap-8">
      <ReviewSummary
        avgRating={vehicle.avgRating}
        reviewCount={vehicle.reviewCount}
        breakdown={vehicle.ratingBreakdown}
        empty="No reviews yet. Be the first to rent this car."
        testId="car-rating"
      />
      {vehicle.reviewCount > 0 && <ReviewList query={reviews} testId="car-reviews" />}
    </div>
  );
}
