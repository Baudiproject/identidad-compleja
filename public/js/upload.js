// public/js/upload.js (con efecto REVEAL)

// --- 👇 Sincronizado con tu CSS (1.7s = 1700ms) 👇 ---
const REVEAL_DURATION_MS = 1700; 

/**
 * Función que dispara la animación de revelado de texto
 */
function revealText(element) {
  element.classList.remove('is-revealing');
  void element.offsetWidth;
  element.classList.add('is-revealing');

  // Le decimos a la cabeza que "inicie el escaneo" y le pasamos la duración
  if (window.headScanStart) {
      window.headScanStart(REVEAL_DURATION_MS);
  }
}

// --- LÓGICA DEL FORMULARIO ---
document.addEventListener('DOMContentLoaded', () => {
  
  const form = document.getElementById('glitchForm');
  if (!form) return; 

  const steps = Array.from(form.querySelectorAll('.form-step'));
  const nextButtons = form.querySelectorAll('.btn-next');
  
  let currentStep = 0;

  function showStep(stepIndex) {
    // Resetea la cabeza al frente cada vez que se muestra un paso
    if (window.headScanReset) {
        window.headScanReset();
    }

    steps.forEach(step => step.classList.remove('active-step'));
    
    const activeStep = steps[stepIndex];
    if (activeStep) {
      activeStep.classList.add('active-step');
      const textElement = activeStep.querySelector('.question-text');
      if (textElement) {
        revealText(textElement); 
      }
    }
  }

  function validateStep(stepIndex) {
    const currentStepElement = steps[stepIndex];
    const input = currentStepElement.querySelector('input'); 
    if (!input) return false;
    if (input.type === 'file') { if (input.files.length === 0) { alert('Por favor, selecciona una imagen para continuar.'); return false; } }
    if (input.type === 'text') { if (input.value.trim() === '') { alert('Por favor, responde la pregunta para continuar.'); return false; } }
    return true; 
  }

  nextButtons.forEach(button => {
    button.addEventListener('click', (e) => {
      // Resetea la cabeza al frente al hacer clic en "Siguiente"
      if (window.headScanReset) {
          window.headScanReset();
      }
      if (!validateStep(currentStep)) {
        return; 
      }
      if (currentStep < steps.length - 1) {
        currentStep++;
        showStep(currentStep);
      }
    });
  });

  showStep(currentStep);
});