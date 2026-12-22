"""Local WebAuthn ceremonies. Credentials identify accounts, not legal identities."""
import hashlib
import json
import secrets
import time

from webauthn import (generate_authentication_options, generate_registration_options,
                      options_to_json, verify_authentication_response, verify_registration_response)
from webauthn.helpers import bytes_to_base64url, base64url_to_bytes
from webauthn.helpers.structs import (AuthenticatorSelectionCriteria, PublicKeyCredentialDescriptor,
                                      ResidentKeyRequirement, UserVerificationRequirement)

RP = 'localhost'
UV = UserVerificationRequirement.REQUIRED


class KeyErrorResponse(Exception):
    pass


def require_key(condition):
    if not condition:
        raise KeyErrorResponse('Kunne ikke bekrefte passnøkkelen. Prøv på nytt.')


def fingerprint(request):
    canonical = json.dumps(request, sort_keys=True, separators=(',', ':'), allow_nan=False)
    return hashlib.sha256(canonical.encode()).digest()


def sensitive(request, book):
    op = request['op']
    if op == 'firm':
        return request['item'].get('bank','') != book.get('firm',{}).get('bank','')
    return op in ('access','restore','backup','codes','goSend','goAttach','issued','paid') or (
        op == 'review' and request.get('decision') == 'approved')


def new_codes(account):
    codes = [secrets.token_hex(10).upper() for _ in range(6)]
    account['reserves'] = [code_hash(code) for code in codes]
    return ['-'.join(code[i:i+5] for i in range(0,len(code),5)) for code in codes]


def code_hash(code):
    return hashlib.sha256(code.strip().replace('-','').upper().encode()).hexdigest()


class Passkeys:
    def __init__(self, port):
        self.origin = f'http://{RP}:{port}'
        self.pending = {}

    def issue(self, options, purpose, **context):
        now = time.monotonic()
        self.pending = {k:v for k,v in self.pending.items() if v['expires']>now}
        if len(self.pending) >= 128:
            raise KeyErrorResponse('Vent litt før du prøver igjen.')
        ticket = secrets.token_urlsafe(32)
        self.pending[ticket] = dict(expires=now+120, challenge=options.challenge,
                                    purpose=purpose, **context)
        return dict(ticket=ticket, options=json.loads(options_to_json(options)))

    def consume(self, proof, purpose):
        challenge = self.pending.pop(proof['ticket'], None)
        require_key(challenge and challenge['expires']>time.monotonic()
                    and challenge['purpose']==purpose)
        return challenge

    def begin_enrollment(self, name, token, account, recovery=None):
        handle = secrets.token_bytes(32)
        options = generate_registration_options(
            rp_id=RP, rp_name='Pocketregnskap', user_name=name, user_id=handle,
            authenticator_selection=AuthenticatorSelectionCriteria(
                resident_key=ResidentKeyRequirement.REQUIRED, require_resident_key=True,
                user_verification=UV))
        return self.issue(options, 'register', name=name, token=token,
                          handle=bytes_to_base64url(handle), recovery=recovery,
                          prior=account.get('passkey',{}).get('id'))

    def enroll(self, users, token, proof):
        c = self.consume(proof, 'register')
        name = c['name']
        account = users[name]
        require_key(c['token']==token and c['prior']==account.get('passkey',{}).get('id'))
        if c['recovery']:
            require_key(c['recovery'] in account.get('reserves',[]))
        else:
            require_key(token and not c['prior'])
        try:
            result = verify_registration_response(
                credential=proof['credential'], expected_challenge=c['challenge'],
                expected_rp_id=RP, expected_origin=self.origin, require_user_verification=True)
        except Exception as exc:
            raise KeyErrorResponse('Kunne ikke registrere passnøkkelen. Start på nytt.') from exc
        key_id = bytes_to_base64url(result.credential_id)
        require_key(not any(a.get('passkey',{}).get('id')==key_id for a in users.values()))
        account['passkey'] = dict(id=key_id, handle=c['handle'], count=result.sign_count,
                                  public=bytes_to_base64url(result.credential_public_key))
        return name, new_codes(account)

    def begin_login(self):
        options = generate_authentication_options(rp_id=RP, user_verification=UV)
        return self.issue(options,'login')

    def login(self, users, proof):
        challenge = self.consume(proof,'login')
        credential = proof['credential']
        for name,account in users.items():
            key = account.get('passkey')
            if key and key['id']==credential['id']:
                require_key(credential['response'].get('userHandle')==key['handle'])
                self.verify(key, challenge, credential)
                return name
        require_key(False)

    def verify(self, key, challenge, credential):
        require_key(key['id']==credential['id'])
        handle = credential['response'].get('userHandle')
        require_key(handle is None or handle==key['handle'])
        try:
            result = verify_authentication_response(
                credential=credential, expected_challenge=challenge['challenge'],
                expected_rp_id=RP, expected_origin=self.origin, require_user_verification=True,
                credential_public_key=base64url_to_bytes(key['public']),
                credential_current_sign_count=key['count'])
        except Exception as exc:
            raise KeyErrorResponse('Kunne ikke bekrefte passnøkkelen. Prøv på nytt.') from exc
        key['count'] = result.new_sign_count

    def authorize(self, request, token, account):
        key = account['passkey']
        proof = request.pop('passkeyProof',None)
        binding = fingerprint(request)
        if not proof:
            options = generate_authentication_options(
                rp_id=RP, user_verification=UV,
                allow_credentials=[PublicKeyCredentialDescriptor(id=base64url_to_bytes(key['id']))])
            return dict(challenge=self.issue(options,'action',token=token,binding=binding))
        c = self.consume(proof,'action')
        require_key(c['token']==token and c['binding']==binding)
        self.verify(key,c,proof['credential'])
