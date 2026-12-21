import json
import unittest
from unittest.mock import patch

import advisor


class AdvisorTest(unittest.TestCase):
    @patch('advisor._enabled', True)
    @patch('advisor.http.client.HTTPConnection')
    def test_local_only_and_no_model_text(self, connection):
        response=connection.return_value.getresponse.return_value
        response.status=200
        topics=['Bonus','Hjemmekontor']
        for candidate, expected in [([1],[1]),([2],[]),([-1],[]),([True],[]),('ukjent',[]),([1,1],[1])]:
            response.read.return_value=json.dumps({'message':{'content':json.dumps({'indices':candidate})}})
            self.assertEqual(advisor.select_topics('Kontor hjemme',topics),expected)
        connection.assert_called_with('127.0.0.1',11434,timeout=20)
        response.read.return_value='invalid'
        self.assertEqual(advisor.select_topics('Kontor hjemme',topics),[])
        connection.return_value.request.side_effect=TimeoutError
        self.assertEqual(advisor.select_topics('Kontor hjemme',topics),[])

    @patch('advisor._enabled',False)
    @patch('advisor.http.client.HTTPConnection')
    def test_default_off(self,connection):
        self.assertEqual(advisor.select_topics('Spørsmål',['Tema']),[])
        connection.assert_not_called()
