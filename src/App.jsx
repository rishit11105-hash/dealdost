
import { useEffect, useState } from "react";
import {
  Search, Heart, Copy, Check, Gift, User, LogOut, Zap
} from "lucide-react";
import { supabase } from "./lib/supabase";
import "./App.css";

const categories = [
  "All", "Food", "Fashion", "Electronics",
  "Travel", "Entertainment"
];

export default function App() {
  const [page, setPage] = useState("Home");
  const [offers, setOffers] = useState([]);
  const [saved, setSaved] = useState([]);
  const [user, setUser] = useState(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // LOAD OFFERS FROM SUPABASE
  async function loadOffers() {
    const { data, error } = await supabase
      .from("offers")
      .select("*")
      .order("id");

    if (error) {
      setMessage("Offers loading error: " + error.message);
      return;
    }

    setOffers(data || []);
  }

  // LOAD USER'S SAVED OFFERS
  async function loadSaved(userId) {
    const { data, error } = await supabase
      .from("saved_offers")
      .select("offer_id")
      .eq("user_id", userId);

    if (error) {
      setMessage("Saved offers error: " + error.message);
      return;
    }

    setSaved((data || []).map(item => item.offer_id));
  }

  // CHECK AUTHENTICATION SESSION
  useEffect(() => {
    let mounted = true;

    async function initialize() {
      await loadOffers();

      const { data, error } = await supabase.auth.getSession();

      if (error) {
        console.error("Session error:", error.message);
      }

      if (!mounted) return;

      const currentUser = data.session?.user || null;
      setUser(currentUser);

      if (currentUser) {
        await loadSaved(currentUser.id);
      }

      if (mounted) setLoading(false);
    }

    initialize();

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event, session) => {
      const currentUser = session?.user || null;

      setUser(currentUser);

      if (currentUser) {
        setTimeout(() => {
          loadSaved(currentUser.id);
        }, 0);
      } else {
        setSaved([]);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // NAVIGATION
  function navigate(p) {
    setPage(p);
    setMessage("");
    setSearch("");
    setCategory("All");
  }

  // REGISTER WITH SUPABASE
  async function register(e) {
    e.preventDefault();

    if (busy) return;

    if (password.length < 6) {
      setMessage("Password must contain at least 6 characters.");
      return;
    }

    if (!username.trim()) {
      setMessage("Please enter a username.");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            username: username.trim()
          }
        }
      });

      // SAFE DEBUGGING: NEVER LOG PASSWORDS OR TOKENS
      console.log("SIGNUP USER ID:", data?.user?.id);
      console.log("SIGNUP SESSION:", !!data?.session);
      console.log("SIGNUP ERROR:", error?.message || null);

      if (error) {
        setMessage("Registration failed: " + error.message);
        return;
      }

      if (!data.user) {
        setMessage("Registration response did not contain a user. Please try again.");
        return;
      }

      if (data.session) {
        setUser(data.user);
        await loadSaved(data.user.id);
        setPage("Dashboard");
        setMessage("Account created successfully!");
      } else {
        setPage("Login");
        setMessage(
          "Account created! Please check your email if confirmation is required, then log in."
        );
      }
    } catch (err) {
      setMessage("Unexpected error: " + err.message);
    } finally {
      setBusy(false);
    }
  }

  // LOGIN WITH SUPABASE
  async function login(e) {
    e.preventDefault();

    if (busy) return;

    setBusy(true);
    setMessage("");

    try {
      const { data, error } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        });

      if (error) {
        setMessage("Login failed: " + error.message);
        return;
      }

      setUser(data.user);
      await loadSaved(data.user.id);
      setPage("Dashboard");
      setMessage("Welcome back!");
    } catch (err) {
      setMessage("Unexpected error: " + err.message);
    } finally {
      setBusy(false);
    }
  }

  // LOGOUT
  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage("Logout failed: " + error.message);
      return;
    }

    setUser(null);
    setSaved([]);
    setPage("Home");
    setMessage("Logged out successfully.");
  }

  // SAVE OR REMOVE A COUPON
  async function toggleSave(id) {
    if (!user) {
      setMessage("Please log in to save coupons.");
      setPage("Login");
      return;
    }

    if (saved.includes(id)) {
      const { error } = await supabase
        .from("saved_offers")
        .delete()
        .eq("user_id", user.id)
        .eq("offer_id", id);

      if (error) {
        setMessage("Could not remove offer: " + error.message);
        return;
      }

      setSaved(old => old.filter(x => x !== id));
      setMessage("Offer removed from saved deals.");
    } else {
      const { error } = await supabase
        .from("saved_offers")
        .insert({
          user_id: user.id,
          offer_id: id
        });

      if (error) {
        setMessage("Could not save offer: " + error.message);
        return;
      }

      setSaved(old => [...old, id]);
      setMessage("Offer saved successfully!");
    }
  }

  // COPY COUPON CODE
  async function copyCode(code) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      setTimeout(() => setCopied(""), 1800);
    } catch {
      setMessage("Copy failed. Please copy manually: " + code);
    }
  }

  // RECORD REDEMPTION
  async function redeem(id) {
    if (!user) {
      setMessage("Please log in to redeem an offer.");
      setPage("Login");
      return;
    }

    const { error } = await supabase
      .from("redemptions")
      .insert({
        user_id: user.id,
        offer_id: id
      });

    if (error) {
      setMessage("Redemption failed: " + error.message);
      return;
    }

    const offer = offers.find(item => item.id === id);

    if (offer) {
      await copyCode(offer.coupon_code);
    }

    setMessage("Redemption recorded successfully!");
  }

  // SEARCH AND FILTER
  const filtered = offers.filter(d =>
    (category === "All" || d.category === category) &&
    (
      d.brand + " " +
      d.title + " " +
      (d.description || "") + " " +
      d.category
    ).toLowerCase().includes(search.toLowerCase())
  );

  const shown = page === "Saved"
    ? offers.filter(d => saved.includes(d.id))
    : filtered;

  if (loading) {
    return <div className="loading">Loading DealDost...</div>;
  }

  return (
    <div className="app">

      {/* NAVBAR */}
      <header className="navbar">
        <div className="logo" onClick={() => navigate("Home")}>
          Deal<span>Dost.</span>
        </div>

        <nav>
          {["Home", "Explore", "Categories", "Saved", "About"].map(p => (
            <button
              key={p}
              className={page === p ? "active" : ""}
              onClick={() => navigate(p)}
            >
              {p}
            </button>
          ))}
        </nav>

        {user ? (
          <button className="login-btn" onClick={() => navigate("Dashboard")}>
            <User size={16}/> Account
          </button>
        ) : (
          <button className="login-btn" onClick={() => navigate("Login")}>
            Login / Register
          </button>
        )}
      </header>

      <main>

        {/* NOTIFICATIONS */}
        {message && (
          <div className="notice" role="status">
            {message}
            <button onClick={() => setMessage("")}>×</button>
          </div>
        )}

        {/* HOME PAGE */}
        {page === "Home" && (
          <>
            <section className="hero">
              <div>
                <span className="eyebrow">
                  <Zap size={15}/> SMART SHOPPING STARTS HERE
                </span>

                <h1>
                  Good deals.<br/>
                  <span>Great savings.</span>
                </h1>

                <p>
                  Discover amazing coupons, exclusive discounts
                  and cashback offers — all in one place.
                </p>

                <button className="primary" onClick={() => navigate("Explore")}>
                  Explore deals →
                </button>
              </div>

              <div className="hero-art">
                <Gift size={75}/>
                <strong>50% OFF</strong>
                <small>YOUR NEXT DEAL</small>
              </div>
            </section>

            <section className="stats">
              <div>
                <strong>{offers.length}</strong>
                <small>Available offers</small>
              </div>
              <div>
                <strong>50+</strong>
                <small>Popular brands</small>
              </div>
              <div>
                <strong>100%</strong>
                <small>Free to explore</small>
              </div>
            </section>

            <h2>Trending offers</h2>

            <DealGrid
              items={offers.slice(0, 4)}
              saved={saved}
              toggleSave={toggleSave}
              copyCode={copyCode}
              copied={copied}
              redeem={redeem}
            />

            <div className="center">
              <button className="outline" onClick={() => navigate("Explore")}>
                View all offers →
              </button>
            </div>
          </>
        )}

        {/* EXPLORE / CATEGORIES / SAVED */}
        {["Explore", "Categories", "Saved"].includes(page) && (
          <>
            <section className="heading">
              <span className="eyebrow">DISCOVER & SAVE</span>
              <h1>
                {page === "Saved"
                  ? "Your saved deals"
                  : page === "Categories"
                    ? "Browse categories"
                    : "Explore all offers"}
              </h1>
              <p>Find the right deal and make every purchase count.</p>
            </section>

            {page !== "Saved" && (
              <>
                <div className="search">
                  <Search/>
                  <input
                    placeholder="Search brands, offers or coupons..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                  />
                </div>

                <div className="filters">
                  {categories.map(c => (
                    <button
                      key={c}
                      className={category === c ? "selected" : ""}
                      onClick={() => setCategory(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </>
            )}

            <DealGrid
              items={shown}
              saved={saved}
              toggleSave={toggleSave}
              copyCode={copyCode}
              copied={copied}
              redeem={redeem}
            />

            {shown.length === 0 && (
              <p className="empty">
                No offers found. Try another search!
              </p>
            )}
          </>
        )}

        {/* ABOUT */}
        {page === "About" && (
          <section className="heading about">
            <span className="eyebrow">ABOUT DEALDOST</span>
            <h1>Making savings simple.</h1>

            <p>
              Online shoppers often waste time searching across
              multiple websites for valid coupons, discounts and
              cashback opportunities. DealDost brings these offers
              together in one convenient platform.
            </p>

            <div className="about-grid">
              <article>
                <Search/>
                <h3>Easy discovery</h3>
                <p>Search offers across multiple categories.</p>
              </article>

              <article>
                <Gift/>
                <h3>Better savings</h3>
                <p>Discover discounts and promotional codes.</p>
              </article>

              <article>
                <Heart/>
                <h3>Save favourites</h3>
                <p>Keep your favourite offers together.</p>
              </article>
            </div>
          </section>
        )}

        {/* LOGIN AND REGISTER */}
        {(page === "Login" || page === "Register") && (
          <section className="auth-wrap">
            <form
              className="auth-card"
              onSubmit={page === "Login" ? login : register}
            >
              <div className="auth-icon">
                <User size={28}/>
              </div>

              <h1>
                {page === "Login" ? "Welcome back!" : "Join DealDost"}
              </h1>

              <p>
                {page === "Login"
                  ? "Log in to discover more savings."
                  : "Create an account and start saving."}
              </p>

              {page === "Register" && (
                <>
                  <label>Username</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    placeholder="Choose a username"
                  />
                </>
              )}

              <label>Email address</label>
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="Enter your email"
              />

              <label>Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="At least 6 characters"
              />

              <button
                className="primary full"
                type="submit"
                disabled={busy}
              >
                {busy
                  ? "Please wait..."
                  : page === "Login"
                    ? "Login"
                    : "Create account"}
              </button>

              <p className="switch">
                {page === "Login"
                  ? "New here?"
                  : "Already registered?"}

                <a
                  onClick={() => {
                    setMessage("");
                    setPage(page === "Login" ? "Register" : "Login");
                  }}
                >
                  {page === "Login"
                    ? " Create an account"
                    : " Login"}
                </a>
              </p>
            </form>
          </section>
        )}

        {/* USER DASHBOARD */}
        {page === "Dashboard" && (
          <section className="heading dashboard">
            <span className="eyebrow">YOUR ACCOUNT</span>
            <h1>Welcome!</h1>
            <p>{user?.email}</p>

            <div className="stats">
              <div>
                <strong>{saved.length}</strong>
                <small>Saved offers</small>
              </div>
              <div>
                <strong>{offers.length}</strong>
                <small>Available offers</small>
              </div>
            </div>

            <button className="outline" onClick={() => navigate("Saved")}>
              View saved deals
            </button>

            <button className="logout" onClick={logout}>
              <LogOut size={16}/> Log out
            </button>
          </section>
        )}

      </main>

      {/* FOOTER */}
      <footer>
        <div className="logo">Deal<span>Dost.</span></div>
        <p>Discover more. Spend smarter. Save better.</p>
        <small>© 2026 DealDost. All rights reserved.</small>
      </footer>
    </div>
  );
}

// REUSABLE OFFER CARD COMPONENT
function DealGrid({
  items,
  saved,
  toggleSave,
  copyCode,
  copied,
  redeem
}) {
  const brandColors = {
    Swiggy: "#fc8019",
    Myntra: "#ff3f6c",
    Amazon: "#232f3e",
    Zomato: "#e23744",
    Ajio: "#333333",
    MakeMyTrip: "#1769aa",
    Croma: "#008b8b",
    BookMyShow: "#dc3545"
  };

  return (
    <div className="deal-grid">
      {items.map(d => (
        <article className="deal-card" key={d.id}>
          <div className="deal-top">
            <div
              className="brand-icon"
              style={{
                background: brandColors[d.brand] || "#7453e9"
              }}
            >
              {d.brand[0]}
            </div>

            <button
              className="heart"
              onClick={() => toggleSave(d.id)}
              aria-label="Save offer"
            >
              <Heart
                size={20}
                fill={saved.includes(d.id) ? "#ef476f" : "none"}
                color={saved.includes(d.id) ? "#ef476f" : "#999"}
              />
            </button>
          </div>

          <span className="category">{d.category}</span>

          <h3>{d.title}</h3>
          <p>{d.description}</p>

          <div className="deal-bottom">
            <div>
              <small>COUPON CODE</small>
              <strong>{d.coupon_code}</strong>
            </div>

            <button onClick={() => copyCode(d.coupon_code)}>
              {copied === d.coupon_code
                ? <Check size={15}/>
                : <Copy size={15}/>}
              {copied === d.coupon_code ? "Copied" : "Copy"}
            </button>
          </div>

          <button
            className="primary redeem"
            onClick={() => redeem(d.id)}
          >
            Redeem offer →
          </button>
        </article>
      ))}
    </div>
  );
}
