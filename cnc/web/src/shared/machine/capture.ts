// Flag set while a key is being captured, so global shortcuts stay quiet.
let capturing = false;

export const setKeyCapture = (on: boolean) => {
  capturing = on;
};
export const isKeyCapturing = () => capturing;
