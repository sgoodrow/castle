Feature: Checking an item's price
  A raider runs /price with an item's name to see what it sells for on Green: the median price players
  ask in /auction, what buyers offer, the range most asks fall in, who posted it in the last 7 days, and a
  chart of the year's posts. Prices come from The Block API. Only the raider who ran /price sees
  the answer. While a raider types the name, /price offers the catalog's item names.

  Background:
    Given Rhea is a Castle raider
    And The Block API's catalog has these items:
      | name                       |
      | Cloak of Flames            |
      | Flame Agate                |
      | Flameless Lantern          |
      | Fungus Covered Scale Tunic |
      | Rusty Dagger               |

  Scenario: A raider sees what an item sells for on Green, with a chart
    Given The Block API has Cloak of Flames's Green market:
      """
      {
        "price_pp": 23500, "price_window": "30d", "price_listings": 10,
        "wts": { "auctions": 204, "median": 24000, "p25": 22000, "p75": 25000 },
        "wtb": { "auctions": 39, "median": 20000, "p25": 20000, "p75": 22000 },
        "active": {
          "sellers": [{ "name": "Smidy", "last_price": null }, { "name": "Aucbot", "last_price": 26000 }],
          "buyers": [{ "name": "Tobaz", "last_price": 21000 }]
        }
      }
      """
    And Cloak of Flames was posted for sale for 24000 on each of the last 60 days
    When Rhea runs /price for "Cloak of Flames"
    Then Rhea's answer is titled "Cloak of Flames"
    And Rhea's answer says:
      """
      **WTS 23.5k** · median of 10 sellers, last 30 days
      **WTB 20k** · median of 39 posts, last year
      Half of this year's 204 WTS posts asked 22k–25k

      **Last 7 days**
      Selling: Smidy, Aucbot 26k
      Buying: Tobaz 21k
      """
    And Rhea's answer is footed "Green · platinum asked in /auction"
    And Rhea's answer has a price chart
    And Only Rhea sees the answer

  Scenario: Only the first five traders on a side are named
    Given The Block API has Cloak of Flames's Green market:
      """
      {
        "active": {
          "sellers": [
            { "name": "Aa", "last_price": null }, { "name": "Bb", "last_price": null },
            { "name": "Cc", "last_price": null }, { "name": "Dd", "last_price": null },
            { "name": "Ee", "last_price": null }, { "name": "Ff", "last_price": null },
            { "name": "Gg", "last_price": null }
          ],
          "buyers": [
            { "name": "Ha", "last_price": null }, { "name": "Hb", "last_price": null },
            { "name": "Hc", "last_price": null }, { "name": "Hd", "last_price": null },
            { "name": "He", "last_price": null }, { "name": "Hf", "last_price": null },
            { "name": "Hg", "last_price": null }, { "name": "Hh", "last_price": null },
            { "name": "Hi", "last_price": null }, { "name": "Hj", "last_price": null }
          ]
        }
      }
      """
    When Rhea runs /price for "Cloak of Flames"
    Then Rhea's answer says:
      """
      No one has posted a price for it in the last year.

      **Last 7 days**
      Selling: Aa, Bb, Cc, Dd, Ee +2 more
      Buying: Ha, Hb, Hc, Hd, He and others
      """

  Scenario: An item too few sellers priced says so
    Given The Block API has Rusty Dagger's Green market:
      """
      { "wts": { "auctions": 1, "median": 5, "p25": 5, "p75": 5 } }
      """
    And Rusty Dagger was posted for sale for 5 on each of the last 1 days
    When Rhea runs /price for "Rusty Dagger"
    Then Rhea's answer says:
      """
      **WTS** · too few sellers to price
      Half of this year's 1 WTS post asked 5
      """
    And Rhea's answer has a price chart

  Scenario: An item no one has posted has no chart
    Given The Block API has Rusty Dagger's Green market:
      """
      {}
      """
    When Rhea runs /price for "Rusty Dagger"
    Then Rhea's answer says:
      """
      No one has posted a price for it in the last year.
      """
    And Rhea's answer has no chart

  Scenario: The API's spelling of the item is the answer's title
    Given The Block API has Fungus Covered Scale Tunic's Green market:
      """
      {}
      """
    And The Block API knows "fcst" as Fungus Covered Scale Tunic
    When Rhea runs /price for "fcst"
    Then Rhea's answer is titled "Fungus Covered Scale Tunic"

  Scenario: A name The Block API doesn't know is answered so, without repeating it
    When Rhea runs /price for "@everyone"
    Then Rhea is answered "Error: No item has that name. Pick one from the list as you type it."

  Scenario: A member who isn't a raider is told no, and The Block API isn't asked
    Given Mona is a Castle member
    And The Block API has Cloak of Flames's Green market:
      """
      {}
      """
    When Mona runs /price for "Cloak of Flames"
    Then Mona is answered "Error: Must be a raider to use this command"
    And The Block API was asked nothing

  Scenario: When The Block API can't be reached, the raider is told to try again
    Given The Block API can't be reached
    When Rhea runs /price for "Cloak of Flames"
    Then Rhea is answered "Error: The prices can't be reached right now. Try again in a minute."

  Scenario: Typing a name offers the items that start with it, then those that contain it
    When Rhea types "flam" for /price's item
    Then Rhea is offered "Flame Agate, Flameless Lantern, Cloak of Flames"
