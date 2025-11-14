<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Jewellery Shop</title>
  <style>
    /* Simple clean styling */
    body { font-family: system-ui, -apple-system, Roboto, "Helvetica Neue", Arial; margin:0; padding:20px; background:#f8f8fa; color:#111; }
    header{display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;}
    h1{margin:0;font-size:1.4rem;}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px;}
    .card{background:#fff;border-radius:12px;padding:12px;box-shadow:0 6px 18px rgba(20,20,30,0.06);}
    .card img{width:100%;height:160px;object-fit:cover;border-radius:8px;margin-bottom:8px;}
    .product-title{font-weight:600;margin-bottom:6px;}
    .price{font-weight:700;margin-bottom:10px;}
    button{background:#0b6efd;border:none;color:white;padding:8px 12px;border-radius:8px;cursor:pointer;}
    .cart-btn{background:#111;color:#fff;padding:6px 10px;border-radius:8px;}
    #cartPanel{position:fixed;right:20px;top:70px; width:320px;max-height:70vh;overflow:auto;background:#fff;padding:12px;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,0.12);display:none;}
    .cart-item{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #eee;}
    .cart-footer{margin-top:12px;display:flex;justify-content:space-between;align-items:center;}
    .small{font-size:0.9rem;color:#555;}
  </style>
  <!-- Firebase SDKs -->
  <script src="https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js"></script>
  <script src="https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore-compat.js"></script>
  <!-- Paystack inline -->
  <script src="https://js.paystack.co/v1/inline.js"></script>
</head>
<body>
  <header>
    <h1>Jewellery Shop</h1>
    <div>
      <button id="toggleCart" class="cart-btn">Cart (<span id="cartCount">0</span>)</button>
    </div>
  </header>

  <main>
    <section id="productsSection" class="grid"></section>
  </main>

  <aside id="cartPanel">
    <h3>Your Cart</h3>
    <div id="cartItems"></div>
    <div class="cart-footer">
      <div>
        <div class="small">Total</div>
        <div id="cartTotal">GHS 0.00</div>
      </div>
      <div>
        <button id="checkoutBtn">Checkout</button>
      </div>
    </div>
  </aside>

<script>
  // ======== CONFIGURE THESE BEFORE USING =========
  // 1) Firebase config - create a Firebase project and replace below:
  const firebaseConfig = {
    apiKey: "YOUR_FIREBASE_API_KEY",
    authDomain: "YOUR_FIREBASE_PROJECT.firebaseapp.com",
    projectId: "YOUR_FIREBASE_PROJECT",
    storageBucket: "YOUR_FIREBASE_PROJECT.appspot.com",
    messagingSenderId: "SENDER_ID",
    appId: "APP_ID"
  };

  // 2) Paystack public key (test or live)
  const PAYSTACK_PUBLIC_KEY = "YOUR_PAYSTACK_PUBLIC_KEY";

  // 3) Backend URL for verifying payment after success (replace with your deployed endpoint)
  const BACKEND_VERIFY_URL = "https://YOUR_BACKEND_DOMAIN/verify"; // POST { reference }

  // ===============================================

  // Initialize Firebase
  firebase.initializeApp(firebaseConfig);
  const db = firebase.firestore();

  // Utilities
  function formatGhs(amountCedi) {
    return 'GHS ' + amountCedi.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2});
  }

  // Cart management (localStorage)
  const CART_KEY = 'jewel_cart_v1';
  function getCart(){ return JSON.parse(localStorage.getItem(CART_KEY) || '[]'); }
  function saveCart(cart){ localStorage.setItem(CART_KEY, JSON.stringify(cart)); renderCart(); updateCount(); }

  function addToCart(product){
    const cart = getCart();
    const found = cart.find(i=>i.id===product.id);
    if(found) found.qty++;
    else cart.push({...product, qty:1});
    saveCart(cart);
  }

  function removeFromCart(id){
    let cart = getCart();
    cart = cart.filter(i=>i.id!==id);
    saveCart(cart);
  }

  function changeQty(id, delta){
    const cart = getCart();
    const it = cart.find(i=>i.id===id);
    if(!it) return;
    it.qty = Math.max(1, it.qty + delta);
    saveCart(cart);
  }

  function cartTotalAmount(){
    const cart = getCart();
    return cart.reduce((s,i)=>s + (i.price * i.qty), 0);
  }

  function updateCount(){
    const count = getCart().reduce((s,i)=>s + i.qty, 0);
    document.getElementById('cartCount').innerText = count;
  }

  function renderCart(){
    const el = document.getElementById('cartItems');
    const cart = getCart();
    if(cart.length===0){ el.innerHTML = '<div class="small">Your cart is empty</div>'; document.getElementById('cartTotal').innerText = formatGhs(0); return; }
    el.innerHTML = '';
    cart.forEach(item=>{
      const div = document.createElement('div'); div.className='cart-item';
      div.innerHTML = `
        <div>
          <div style="font-weight:600">${item.title}</div>
          <div class="small">${formatGhs(item.price)} × ${item.qty}</div>
        </div>
        <div style="text-align:right">
          <div style="margin-bottom:6px">${formatGhs(item.price * item.qty)}</div>
          <div>
            <button onclick="changeQty('${item.id}', -1)" style="margin-right:6px">-</button>
            <button onclick="changeQty('${item.id}', 1)">+</button>
            <button onclick="removeFromCart('${item.id}')" style="margin-left:8px">Remove</button>
          </div>
        </div>
      `;
      el.appendChild(div);
    });
    document.getElementById('cartTotal').innerText = formatGhs(cartTotalAmount());
  }

  window.changeQty = changeQty;
  window.removeFromCart = removeFromCart;

  // Toggle cart panel
  const cartPanel = document.getElementById('cartPanel');
  document.getElementById('toggleCart').addEventListener('click', ()=>{
    cartPanel.style.display = cartPanel.style.display === 'block' ? 'none' : 'block';
    renderCart();
  });

  // Load products from Firestore
  async function loadProducts(){
    const section = document.getElementById('productsSection');
    section.innerHTML = '<div class="small">Loading products…</div>';
    try {
      const snapshot = await db.collection('products').orderBy('title').get();
      if(snapshot.empty){ section.innerHTML = '<div class="small">No products added (add them in Firestore).</div>'; return; }
      section.innerHTML = '';
      snapshot.forEach(doc=>{
        const p = doc.data();
        const card = document.createElement('div'); card.className='card';
        card.innerHTML = `
          <img src="${p.image || 'https://via.placeholder.com/400x300?text=Product'}" alt="${p.title}">
          <div class="product-title">${p.title}</div>
          <div class="small">${p.description || ''}</div>
          <div class="price" style="margin-top:8px">${formatGhs(p.price)}</div>
          <div style="display:flex;gap:8px">
            <button onclick='addToCart(${JSON.stringify({id:doc.id, title:p.title, price:p.price, image:p.image})})'>Add to cart</button>
            <button onclick='buyNow(${JSON.stringify({id:doc.id, title:p.title, price:p.price, image:p.image})})' style="background:#12b981">Buy now</button>
          </div>
        `;
        section.appendChild(card);
      });
    } catch(err){
      console.error(err);
      section.innerHTML = '<div class="small">Failed to load products. Check Firebase config & Firestore rules.</div>';
    }
  }

  // Checkout - uses Paystack inline
  document.getElementById('checkoutBtn').addEventListener('click', ()=> {
    const cart = getCart();
    if(cart.length===0){ alert('Cart is empty'); return; }
    const email = prompt('Enter customer email for receipt (required by Paystack):');
    if(!email) return;
    startPaystackCheckout(cartTotalAmount(), email, cart);
  });

  // Buy now for single product
  function buyNow(product){
    const email = prompt('Enter customer email:');
    if(!email) return;
    startPaystackCheckout(product.price, email, [product]);
  }

  function startPaystackCheckout(amountInCedi, email, items){
    const amountKobo = Math.round(amountInCedi * 100); // Paystack expects kobo
    const handler = PaystackPop.setup({
      key: PAYSTACK_PUBLIC_KEY,
      email: email,
      amount: amountKobo,
      currency: "GHS",
      metadata: {
        custom_fields: [
          { display_name: "Cart items", variable_name: "items", value: JSON.stringify(items) }
        ]
      },
      callback: function(response){
        // response.reference
        alert('Payment complete! Reference: ' + response.reference);
        // IMPORTANT: verify payment on server
        fetch(BACKEND_VERIFY_URL, {
          method: 'POST',
          headers: {'Content-Type':'application/json'},
          body: JSON.stringify({ reference: response.reference })
        }).then(r => r.json()).then(data => {
          if(data && data.status === 'success'){
            alert('Payment verified. Order placed.');
            // Optionally clear cart
            localStorage.removeItem(CART_KEY);
            renderCart(); updateCount();
            cartPanel.style.display='none';
          } else {
            alert('Payment could not be verified on server. Contact admin.');
          }
        }).catch(err=>{
          console.error(err);
          alert('Failed to verify payment with server.');
        });
      },
      onClose: function(){
        console.log('Payment window closed.');
      }
    });
    handler.openIframe();
  }

  // initial
  updateCount();
  renderCart();
  loadProducts();

</script>
<script type="module">
      // Import the functions you need from the SDKs you need
      import { initializeApp } from "firebase/app";
      import { getAnalytics } from "firebase/analytics";
      // TODO: Add SDKs for Firebase products that you want to use
      // https://firebase.google.com/docs/web/setup#available-libraries

      // Your web app's Firebase configuration
      // For Firebase JS SDK v7.20.0 and later, measurementId is optional
      const firebaseConfig = {
        apiKey: "AIzaSyDMemNCCnlCeIUlvFgJcC69Zf-8i-hWpnY",
        authDomain: "jewelleryshop-b479d.firebaseapp.com",
        projectId: "jewelleryshop-b479d",
        storageBucket: "jewelleryshop-b479d.firebasestorage.app",
        messagingSenderId: "594382933421",
        appId: "1:594382933421:web:79171b4494f66f1209e524",
        measurementId: "G-4H6QPFH29Y",
      };

      // Initialize Firebase
      const app = initializeApp(firebaseConfig);
      const analytics = getAnalytics(app);
    </script>
</body>
</html>