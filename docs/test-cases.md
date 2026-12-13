# Manual Test Cases

| ID  | Test                              | Steps                                                                | Expected result                                                  | Result      |
| --- | --------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------- | ----------- |
| T1  | Register valid driver             | Open register; enter a unique email and a password of 8+ characters. | Account is created and signed in as a driver.                    | Not run yet |
| T2  | Reject short password             | Register with fewer than 8 password characters.                      | "Password must be at least 8 characters." appears.               | Not run yet |
| T3  | Login valid driver                | Login with driver@demo.com and Driver123!.                           | Driver session starts.                                           | Not run yet |
| T4  | Login valid admin                 | Login with admin@demo.com and Admin123!.                             | Admin session starts.                                            | Not run yet |
| T5  | Reject invalid credentials        | Enter an incorrect email or password.                                | "Email or password is incorrect. Try again." appears.            | Not run yet |
| T6  | Logout                            | Sign in and activate Logout.                                         | Session ends and login is available.                             | Not run yet |
| T7  | Block driver from admin           | Sign in as driver and open #admin.                                   | "You do not have access to this page." appears.                  | Not run yet |
| T8  | View lot list                     | Open Lots.                                                           | Three lots show and include free-space counts.                   | Not run yet |
| T9  | View lot spaces                   | Open a lot.                                                          | Each space shows text, icon, and colour status.                  | Not run yet |
| T10 | Apply combined filters            | Set price, destination, distance, covered, and EV filters.           | Only matching lots remain.                                       | Not run yet |
| T11 | Toggle favorites                  | Favorite a lot.                                                      | That lot is listed first.                                        | Not run yet |
| T12 | Map markers                       | Toggle Map view.                                                     | Leaflet map and popup markers load.                              | Not run yet |
| T13 | Map fallback                      | Block Leaflet CDN and open Map view.                                 | Exact list fallback message appears.                             | Not run yet |
| T14 | Sensor timing                     | Watch sensor status for 30 seconds.                                  | 1–3 spaces change every 5–10 seconds.                            | Not run yet |
| T15 | Sensor reserved protection        | Make a current-time reservation and wait.                            | Reserved space is not changed by sensor.                         | Not run yet |
| T16 | Sensor announcements              | Observe live sensor updates.                                         | Changes announce no more than once per 5 seconds.                | Not run yet |
| T17 | Reject reversed time              | Reserve with end before start.                                       | "End time must be after the start time." appears.                | Not run yet |
| T18 | Reject short/long booking         | Try under 30 minutes and over 8 hours.                               | "A booking must last between 30 minutes and 8 hours." appears.   | Not run yet |
| T19 | Reject past start                 | Choose a start time in the past.                                     | Booking is refused.                                              | Not run yet |
| T20 | Reject overlap                    | Create two overlapping reservations for one space.                   | Exact overlap refusal appears.                                   | Not run yet |
| T21 | Mock payment                      | Complete a valid reservation.                                        | Mock-labelled receipt and mock payment appear.                   | Not run yet |
| T22 | Cancel future booking             | Cancel an upcoming booking.                                          | It moves to Cancelled and displays Refunded.                     | Not run yet |
| T23 | Mask plate and history            | Create a booking and open history.                                   | Plate appears as A*** and history is grouped.                    | Not run yet |
| T24 | Delete old plate                  | Set booking end over 30 days ago or run retained data cleanup.       | Plate value is removed.                                          | Not run yet |
| T25 | Admin lot and space CRUD          | Add, edit, remove a lot and add/remove a space as admin.             | Changes persist in localStorage.                                 | Not run yet |
| T26 | Admin reset and protected removal | Remove a future-booked space and reset demo data.                    | Active-booking exact refusal appears; reset restores demo state. | Not run yet |
