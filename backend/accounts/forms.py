from django import forms
from django.contrib.admin.forms import AdminAuthenticationForm


class AdminLoginForm(AdminAuthenticationForm):
    """The admin sign-in form, asking for a username (a phone number also works)."""

    error_messages = {
        **AdminAuthenticationForm.error_messages,
        "invalid_login": "Wrong username or password.",
    }

    def __init__(self, request=None, *args, **kwargs):
        super().__init__(request, *args, **kwargs)
        field = self.fields["username"]
        field.label = "Username"
        field.max_length = 40
        field.widget = forms.TextInput(attrs={"autofocus": True, "autocapitalize": "none", "autocomplete": "username", "maxlength": 40})
